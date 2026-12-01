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
import {getWebsiteLabel, isRestrictedUrl} from '../utils/url';

let lastCapturedScreenshotTime = 0;
let lastScreenshotDataUrl = '';
const MIN_CAPTURE_INTERVAL_MS = 380;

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
  await updateActionBadge(session);

  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (tab.id && !tab.incognito && !isRestrictedUrl(tab.url)) {
        chrome.tabs.sendMessage(tab.id, {type: 'SESSION_UPDATED', session}).catch(() => {
          // Content script may not be loaded on inactive/discarded tabs
        });
      }
    }
  } catch {
    // Ignore tab query failures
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

async function captureTabScreenshot(
  windowId: number | undefined,
  actionType: Step['actionType'],
  deduplicate: boolean,
  quality: number
): Promise<string | undefined> {
  const now = Date.now();
  if (deduplicate && actionType === 'scroll' && now - lastCapturedScreenshotTime < 1200 && lastScreenshotDataUrl) {
    return lastScreenshotDataUrl;
  }
  if (deduplicate && now - lastCapturedScreenshotTime < MIN_CAPTURE_INTERVAL_MS && lastScreenshotDataUrl) {
    return lastScreenshotDataUrl;
  }

  try {
    const targetWindow = windowId ?? chrome.windows.WINDOW_ID_CURRENT;
    const clampedQuality = Math.max(60, Math.min(95, Math.round(quality * 100)));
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
  if (isRestrictedUrl(targetTab.url)) {
    return {
      ok: false,
      error: 'Chrome internal and restricted pages cannot be recorded. Open a standard http/https website.',
    };
  }

  const injected = await ensureContentScriptInjected(targetTab.id);
  if (!injected) {
    return {ok: false, error: 'Unable to attach recorder to this tab. Try reloading the page.'};
  }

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

async function openDashboardTab(guideId?: string): Promise<void> {
  const baseUrl = chrome.runtime.getURL('dashboard.html');
  const url = guideId ? `${baseUrl}#guide=${encodeURIComponent(guideId)}` : baseUrl;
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
  await broadcastSession({...IDLE_SESSION});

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

async function handleCapturedEvent(
  payload: CapturedEventPayload,
  sender: chrome.runtime.MessageSender
): Promise<RuntimeResponse<void>> {
  const session = await getSession();
  if (session.status !== 'recording' || !session.activeGuideId) {
    return {ok: false, error: 'Not currently recording.'};
  }

  const tab = sender.tab;
  if (tab?.incognito || isRestrictedUrl(payload.url)) {
    return {ok: false, error: 'Restricted or incognito page skipped.'};
  }

  const settings = await getSettings();
  const screenshot = await captureTabScreenshot(
    tab?.windowId,
    payload.actionType,
    settings.deduplicateScreenshots,
    settings.screenshotQuality
  );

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
    guideId: session.activeGuideId,
    order: session.stepCount + 1,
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

  const updatedGuide = await appendOrCoalesceStep(session.activeGuideId, step, {
    coalesceGroupKey: settings.groupRelatedActions ? payload.groupKey : undefined,
  });

  if (updatedGuide) {
    const nextSession: RecordingSession = {
      ...session,
      stepCount: updatedGuide.steps.length,
      lastCaptureAt: Date.now(),
      lastUrl: payload.url,
      lastTitle: payload.pageTitle,
    };
    await broadcastSession(nextSession);
  }

  return {ok: true};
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

// Track navigations during active recording
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete' || tab.incognito || isRestrictedUrl(tab.url)) {
    return;
  }
  const session = await getSession();
  if (session.status !== 'recording' || !session.activeGuideId) {
    return;
  }

  // Ensure widget appears after navigation
  await ensureContentScriptInjected(tabId);
  chrome.tabs.sendMessage(tabId, {type: 'SESSION_UPDATED', session}).catch(() => {});

  if (tab.active && tab.url && tab.url !== session.lastUrl) {
    const settings = await getSettings();
    const screenshot = await captureTabScreenshot(
      tab.windowId,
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
      guideId: session.activeGuideId,
      order: session.stepCount + 1,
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
    const updatedGuide = await appendOrCoalesceStep(session.activeGuideId, step);
    if (updatedGuide) {
      await broadcastSession({
        ...session,
        activeTabId: tabId,
        stepCount: updatedGuide.steps.length,
        lastCaptureAt: Date.now(),
        lastUrl: tab.url,
        lastTitle: tab.title || '',
      });
    }
  }
});

// Sync active tab switches while recording
chrome.tabs.onActivated.addListener(async ({tabId}) => {
  const session = await getSession();
  if (session.status === 'idle') return;
  const tab = await chrome.tabs.get(tabId).catch(() => undefined);
  if (!tab || tab.incognito || isRestrictedUrl(tab.url)) return;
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
        await openDashboardTab(message.guideId);
        sendResponse({ok: true});
        break;
      }
      case 'CAPTURE_EVENT': {
        sendResponse(await handleCapturedEvent(message.payload, sender));
        break;
      }
      case 'RETAKE_SCREENSHOT': {
        const [activeTab] = await chrome.tabs.query({active: true, currentWindow: true});
        if (!activeTab || activeTab.incognito || isRestrictedUrl(activeTab.url)) {
          sendResponse({ok: false, error: 'Switch to a standard web tab to capture a new screenshot.'});
          break;
        }
        const settings = await getSettings();
        const dataUrl = await captureTabScreenshot(
          activeTab.windowId,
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
