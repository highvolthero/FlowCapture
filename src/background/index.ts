import {
  appendOrCoalesceStep,
  createEmptyGuide,
  getGuide,
  replaceStepScreenshot,
} from '../storage/db';
import {getSession, getSettings, saveSession} from '../storage/chromeStorage';
import type {Annotation, Step} from '../types/guide';
import type {CapturedEventPayload, RuntimeMessage, RuntimeResponse} from '../types/messages';
import {IDLE_SESSION, type RecordingSession} from '../types/settings';
import {generateInstruction} from '../utils/instructionGenerator';
import {getWebsiteLabel} from '../utils/url';

let lastCapturedScreenshotTime = 0;
let lastScreenshotDataUrl = '';
const MIN_CAPTURE_INTERVAL_MS = 600;

// Serialize DB step writes so rapid events never race, while Pause/Stop always preempt cleanly
let eventQueue: Promise<void> = Promise.resolve();

async function updateActionBadge(session: RecordingSession): Promise<void> {
  try {
    if (session.status === 'recording') {
      await chrome.action.setBadgeText({text: 'REC'});
      await chrome.action.setBadgeBackgroundColor({color: '#DC2626'});
    } else if (session.status === 'paused') {
      await chrome.action.setBadgeText({text: 'PAU'});
      await chrome.action.setBadgeBackgroundColor({color: '#D97706'});
    } else {
      await chrome.action.setBadgeText({text: ''});
    }
  } catch {
    // Ignore badge errors on unsupported contexts
  }
}

async function broadcastSession(session: RecordingSession): Promise<void> {
  await saveSession(session);
  void updateActionBadge(session);

  // Notify only active tab(s); background/other tabs also sync via chrome.storage.onChanged
  try {
    const activeTabs = await chrome.tabs.query({active: true});
    for (const tab of activeTabs) {
      if (tab.id && !tab.incognito) {
        chrome.tabs.sendMessage(tab.id, {type: 'SESSION_UPDATED', session}).catch(() => {});
      }
    }
  } catch {
    // Ignore
  }
}

async function ensureContentScriptInjected(tabId: number): Promise<boolean> {
  try {
    const pong = await chrome.tabs.sendMessage(tabId, {type: 'PING_CONTENT'}).catch(() => null);
    if (pong?.ok) {
      return true;
    }
    await chrome.scripting.executeScript({
      target: {tabId},
      files: ['content.js'],
    });
    return true;
  } catch {
    return false;
  }
}

async function hideWidgetForScreenshot(tabId?: number): Promise<void> {
  if (typeof tabId !== 'number') return;
  try {
    await Promise.race([
      chrome.tabs.sendMessage(tabId, {type: 'HIDE_WIDGET'}).catch(() => {}),
      new Promise<void>((resolve) => setTimeout(resolve, 100)),
    ]);
  } catch {
    // Ignore if content script not attached
  }
}

function showWidgetAfterScreenshot(tabId?: number): void {
  if (typeof tabId !== 'number') return;
  chrome.tabs.sendMessage(tabId, {type: 'SHOW_WIDGET'}).catch(() => {});
}

async function captureTabScreenshot(
  windowId: number | undefined,
  tabId: number | undefined,
  actionType: Step['actionType'],
  deduplicate: boolean,
  quality: number
): Promise<string | undefined> {
  const now = Date.now();
  if (deduplicate && actionType === 'scroll' && now - lastCapturedScreenshotTime < 1400 && lastScreenshotDataUrl) {
    return lastScreenshotDataUrl;
  }
  if (deduplicate && now - lastCapturedScreenshotTime < MIN_CAPTURE_INTERVAL_MS && lastScreenshotDataUrl) {
    return lastScreenshotDataUrl;
  }

  await hideWidgetForScreenshot(tabId);
  try {
    const targetWindow = windowId ?? chrome.windows.WINDOW_ID_CURRENT;
    const clampedQuality = Math.max(55, Math.min(92, Math.round(quality * 100)));
    const dataUrl = await chrome.tabs.captureVisibleTab(targetWindow, {
      format: 'jpeg',
      quality: clampedQuality,
    });
    if (dataUrl) {
      lastCapturedScreenshotTime = Date.now();
      lastScreenshotDataUrl = dataUrl;
    }
    return dataUrl;
  } catch {
    return undefined;
  } finally {
    showWidgetAfterScreenshot(tabId);
  }
}

async function handleStartRecording(requestedTabId?: number): Promise<RuntimeResponse<RecordingSession>> {
  let targetTab: chrome.tabs.Tab | undefined;
  if (typeof requestedTabId === 'number') {
    targetTab = await chrome.tabs.get(requestedTabId).catch(() => undefined);
  } else {
    const [activeTab] = await chrome.tabs.query({active: true, currentWindow: true});
    targetTab = activeTab;
  }

  if (!targetTab || !targetTab.id) {
    return {ok: false, error: 'No active browser tab found.'};
  }
  if (targetTab.incognito) {
    return {ok: false, error: 'FlowCapture does not record Incognito sessions for privacy.'};
  }

  await ensureContentScriptInjected(targetTab.id);

  const guide = await createEmptyGuide({
    title: 'Recording in progress…',
    website: getWebsiteLabel(targetTab.url),
  });

  const session: RecordingSession = {
    status: 'recording',
    activeGuideId: guide.id,
    activeTabId: targetTab.id,
    startedAt: Date.now(),
    pausedAt: null,
    accumulatedPausedMs: 0,
    stepCount: 0,
    lastCaptureAt: 0,
    lastUrl: targetTab.url || '',
    lastTitle: targetTab.title || '',
  };

  lastCapturedScreenshotTime = 0;
  lastScreenshotDataUrl = '';
  await broadcastSession(session);
  return {ok: true, data: session};
}

async function handlePauseRecording(): Promise<RuntimeResponse<RecordingSession>> {
  const session = await getSession();
  if (session.status !== 'recording') {
    return {ok: false, error: 'Recording is not active.'};
  }
  const updated: RecordingSession = {
    ...session,
    status: 'paused',
    pausedAt: Date.now(),
  };
  await broadcastSession(updated);
  return {ok: true, data: updated};
}

async function handleResumeRecording(): Promise<RuntimeResponse<RecordingSession>> {
  const session = await getSession();
  if (session.status !== 'paused') {
    return {ok: false, error: 'Recording is not paused.'};
  }
  const pausedDuration = session.pausedAt ? Date.now() - session.pausedAt : 0;
  const updated: RecordingSession = {
    ...session,
    status: 'recording',
    pausedAt: null,
    accumulatedPausedMs: session.accumulatedPausedMs + Math.max(0, pausedDuration),
  };
  await broadcastSession(updated);
  return {ok: true, data: updated};
}

async function openDashboardTab(guideId?: string, section?: 'settings' | 'feedback'): Promise<void> {
  const baseUrl = chrome.runtime.getURL('dashboard.html');
  const hash = guideId
    ? `#guide=${encodeURIComponent(guideId)}`
    : section === 'settings'
      ? '#settings'
      : section === 'feedback'
        ? '#feedback'
        : '';
  const url = `${baseUrl}${hash}`;
  const existingTabs = await chrome.tabs.query({url: `${baseUrl}*`});
  if (existingTabs.length > 0 && existingTabs[0].id) {
    await chrome.tabs.update(existingTabs[0].id, {active: true, url});
    if (existingTabs[0].windowId) {
      await chrome.windows.update(existingTabs[0].windowId, {focused: true});
    }
    return;
  }
  await chrome.tabs.create({url});
}

async function handleStopRecording(openDashboard = true): Promise<RuntimeResponse<{guideId: string | null}>> {
  const session = await getSession();
  const guideId = session.activeGuideId;
  // Broadcast idle immediately so floating widget and popup respond with zero lag
  await broadcastSession({...IDLE_SESSION});

  // Wait for any in-flight queued step write before opening the editor
  await eventQueue.catch(() => {});

  if (openDashboard && guideId) {
    const guide = await getGuide(guideId);
    if (guide) {
      await openDashboardTab(guideId);
    } else {
      await openDashboardTab();
    }
  }
  return {ok: true, data: {guideId}};
}

async function processCapturedEvent(
  payload: CapturedEventPayload,
  sender: chrome.runtime.MessageSender
): Promise<void> {
  const session = await getSession();
  if (session.status !== 'recording' || !session.activeGuideId) {
    return;
  }

  const tab = sender.tab;
  if (tab?.incognito) {
    return;
  }

  const settings = await getSettings();
  const screenshot = await captureTabScreenshot(
    tab?.windowId,
    tab?.id,
    payload.actionType,
    settings.deduplicateScreenshots,
    settings.screenshotQuality
  );

  // Re-check session in case Pause/Stop occurred while screenshot was being captured
  const latestSession = await getSession();
  if (latestSession.status !== 'recording' || !latestSession.activeGuideId) {
    return;
  }

  const annotations: Annotation[] = [];
  if (
    settings.autoRedactSensitive &&
    settings.autoBlurSensitiveFields &&
    payload.sensitiveDataRedacted &&
    payload.elementBounds
  ) {
    annotations.push({
      id: crypto.randomUUID(),
      type: 'blur',
      coordinates: {
        x: Math.max(0, payload.elementBounds.x - 0.005),
        y: Math.max(0, payload.elementBounds.y - 0.005),
        width: Math.min(1, payload.elementBounds.width + 0.01),
        height: Math.min(1, payload.elementBounds.height + 0.01),
      },
      colour: '#0F172A',
      content: 'Auto-redacted sensitive field',
    });
  }

  const instruction = generateInstruction(payload);
  const step: Step = {
    id: crypto.randomUUID(),
    guideId: latestSession.activeGuideId,
    order: latestSession.stepCount + 1,
    actionType: payload.actionType,
    instruction,
    screenshot,
    url: payload.url,
    pageTitle: payload.pageTitle,
    timestamp: payload.timestamp || Date.now(),
    elementLabel: payload.elementLabel,
    elementType: payload.elementType,
    elementSelector: payload.elementSelector,
    elementBounds: payload.elementBounds,
    annotations,
    sensitiveDataRedacted: payload.sensitiveDataRedacted,
    groupId: settings.groupRelatedActions ? payload.groupKey : undefined,
  };

  const updatedGuide = await appendOrCoalesceStep(latestSession.activeGuideId, step, {
    coalesceGroupKey: settings.groupRelatedActions ? payload.groupKey : undefined,
  });

  if (updatedGuide) {
    const nextSession: RecordingSession = {
      ...latestSession,
      stepCount: updatedGuide.steps.length,
      lastCaptureAt: Date.now(),
      lastUrl: payload.url,
      lastTitle: payload.pageTitle,
    };
    await saveSession(nextSession);
    void updateActionBadge(nextSession);
    if (tab?.id) {
      chrome.tabs.sendMessage(tab.id, {type: 'SESSION_UPDATED', session: nextSession}).catch(() => {});
    }
  }
}

// Rehydrate badge on service worker startup
chrome.runtime.onStartup.addListener(async () => {
  const session = await getSession();
  await updateActionBadge(session);
});

chrome.runtime.onInstalled.addListener(async () => {
  const session = await getSession();
  await updateActionBadge(session);
});

// Track page loads and SPA route transitions during active or paused recording
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if ((changeInfo.status !== 'complete' && !changeInfo.url) || tab.incognito) {
    return;
  }
  const session = await getSession();
  if (session.status === 'idle' || !session.activeGuideId) {
    return;
  }

  await ensureContentScriptInjected(tabId);
  chrome.tabs.sendMessage(tabId, {type: 'SESSION_UPDATED', session}).catch(() => {});

  if (session.status === 'recording' && tab.active && tab.url && tab.url !== session.lastUrl) {
    eventQueue = eventQueue.then(async () => {
      const latest = await getSession();
      if (latest.status !== 'recording' || !latest.activeGuideId || !tab.url || tab.url === latest.lastUrl) {
        return;
      }
      // Avoid emitting a redundant navigate step right after a link click already captured the transition
      if (latest.lastCaptureAt && Date.now() - latest.lastCaptureAt < 1100) {
        await saveSession({
          ...latest,
          activeTabId: tabId,
          lastUrl: tab.url,
          lastTitle: tab.title || '',
        });
        return;
      }
      const settings = await getSettings();
      const screenshot = await captureTabScreenshot(
        tab.windowId,
        tabId,
        'navigate',
        settings.deduplicateScreenshots,
        settings.screenshotQuality
      );
      const payload: CapturedEventPayload = {
        actionType: 'navigate',
        url: tab.url,
        pageTitle: tab.title || getWebsiteLabel(tab.url),
        timestamp: Date.now(),
        elementLabel: tab.title || getWebsiteLabel(tab.url),
        elementType: 'page',
        elementSelector: 'document',
        sensitiveDataRedacted: false,
      };
      const step: Step = {
        id: crypto.randomUUID(),
        guideId: latest.activeGuideId,
        order: latest.stepCount + 1,
        actionType: 'navigate',
        instruction: generateInstruction(payload),
        screenshot,
        url: tab.url,
        pageTitle: tab.title || '',
        timestamp: payload.timestamp,
        elementLabel: payload.elementLabel,
        elementType: 'page',
        annotations: [],
        sensitiveDataRedacted: false,
      };
      const updatedGuide = await appendOrCoalesceStep(latest.activeGuideId, step);
      if (updatedGuide) {
        const nextSession: RecordingSession = {
          ...latest,
          activeTabId: tabId,
          stepCount: updatedGuide.steps.length,
          lastCaptureAt: Date.now(),
          lastUrl: tab.url,
          lastTitle: tab.title || '',
        };
        await saveSession(nextSession);
        chrome.tabs.sendMessage(tabId, {type: 'SESSION_UPDATED', session: nextSession}).catch(() => {});
      }
    });
  }
});

// Sync active tab switches while recording
chrome.tabs.onActivated.addListener(async ({tabId}) => {
  const session = await getSession();
  if (session.status === 'idle') return;
  const tab = await chrome.tabs.get(tabId).catch(() => undefined);
  if (!tab || tab.incognito) return;
  await ensureContentScriptInjected(tabId);
  chrome.tabs.sendMessage(tabId, {type: 'SESSION_UPDATED', session}).catch(() => {});
});

// Keyboard shortcuts
chrome.commands.onCommand.addListener(async (command) => {
  const session = await getSession();
  if (command === 'toggle-recording') {
    if (session.status === 'idle') {
      await handleStartRecording();
    } else {
      await handleStopRecording(true);
    }
  } else if (command === 'pause-recording') {
    if (session.status === 'recording') {
      await handlePauseRecording();
    } else if (session.status === 'paused') {
      await handleResumeRecording();
    }
  }
});

// Runtime messaging router
chrome.runtime.onMessage.addListener((message: RuntimeMessage, sender, sendResponse) => {
  (async () => {
    switch (message.type) {
      case 'GET_SESSION': {
        const session = await getSession();
        sendResponse({ok: true, data: session});
        break;
      }
      case 'START_RECORDING': {
        sendResponse(await handleStartRecording(message.tabId));
        break;
      }
      case 'PAUSE_RECORDING': {
        sendResponse(await handlePauseRecording());
        break;
      }
      case 'RESUME_RECORDING': {
        sendResponse(await handleResumeRecording());
        break;
      }
      case 'STOP_RECORDING': {
        sendResponse(await handleStopRecording(message.openDashboard ?? true));
        break;
      }
      case 'OPEN_DASHBOARD': {
        await openDashboardTab(message.guideId, message.section);
        sendResponse({ok: true});
        break;
      }
      case 'CAPTURE_EVENT': {
        // Respond immediately so content script never stalls; serialize DB & screenshot work in background queue
        sendResponse({ok: true});
        eventQueue = eventQueue.then(() => processCapturedEvent(message.payload, sender)).catch(() => {});
        break;
      }
      case 'RETAKE_SCREENSHOT': {
        const extPrefix = chrome.runtime.getURL('');
        const [activeTab] = await chrome.tabs.query({active: true, currentWindow: true});
        let targetTab = activeTab;

        if (!targetTab || targetTab.incognito || targetTab.url?.startsWith(extPrefix)) {
          const allActiveTabs = await chrome.tabs.query({active: true});
          const externalTab = allActiveTabs.find(
            (t) => !t.incognito && t.url && !t.url.startsWith(extPrefix)
          );
          if (!externalTab) {
            sendResponse({
              ok: false,
              error:
                'Open the target webpage in a separate Chrome window to capture it directly, or upload a replacement image.',
            });
            break;
          }
          targetTab = externalTab;
        }

        const settings = await getSettings();
        const dataUrl = await captureTabScreenshot(
          targetTab.windowId,
          targetTab.id,
          'manual',
          false,
          settings.screenshotQuality
        );
        if (!dataUrl) {
          sendResponse({ok: false, error: 'Could not capture the visible tab.'});
          break;
        }
        await replaceStepScreenshot(message.guideId, message.stepId, dataUrl);
        sendResponse({ok: true, data: dataUrl});
        break;
      }
      default:
        sendResponse({ok: false, error: 'Unknown message type'});
    }
  })().catch((err) => {
    sendResponse({ok: false, error: err instanceof Error ? err.message : 'Service worker error'});
  });
  return true;
});
