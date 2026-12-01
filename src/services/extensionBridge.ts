import {getSession, isExtensionRuntime} from '../storage/chromeStorage';
import type {RuntimeMessage, RuntimeResponse} from '../types/messages';
import type {RecordingSession} from '../types/settings';

async function sendToBackground<T = unknown>(message: RuntimeMessage): Promise<RuntimeResponse<T>> {
  if (!isExtensionRuntime()) {
    return {ok: false, error: 'Chrome Extension APIs are active only when loaded in Chrome.'};
  }
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, (response: RuntimeResponse<T> | undefined) => {
      if (chrome.runtime.lastError) {
        resolve({ok: false, error: chrome.runtime.lastError.message});
        return;
      }
      resolve(response ?? {ok: false, error: 'No response from FlowCapture service worker.'});
    });
  });
}

export async function fetchRecordingSession(): Promise<RecordingSession> {
  if (isExtensionRuntime()) {
    const res = await sendToBackground<RecordingSession>({type: 'GET_SESSION'});
    if (res.ok && res.data) {
      return res.data;
    }
  }
  return getSession();
}

export async function startRecording(tabId?: number): Promise<RuntimeResponse<RecordingSession>> {
  return sendToBackground<RecordingSession>({type: 'START_RECORDING', tabId});
}

export async function pauseRecording(): Promise<RuntimeResponse<RecordingSession>> {
  return sendToBackground<RecordingSession>({type: 'PAUSE_RECORDING'});
}

export async function resumeRecording(): Promise<RuntimeResponse<RecordingSession>> {
  return sendToBackground<RecordingSession>({type: 'RESUME_RECORDING'});
}

export async function stopRecording(openDashboard = true): Promise<RuntimeResponse<{guideId: string | null}>> {
  return sendToBackground<{guideId: string | null}>({type: 'STOP_RECORDING', openDashboard});
}

export async function openExtensionDashboard(guideId?: string): Promise<void> {
  if (isExtensionRuntime()) {
    await sendToBackground({type: 'OPEN_DASHBOARD', guideId});
    return;
  }
  const url = guideId ? `#guide=${encodeURIComponent(guideId)}` : '#dashboard';
  window.location.hash = url;
}

export async function retakeStepScreenshot(guideId: string, stepId: string): Promise<RuntimeResponse<string>> {
  return sendToBackground<string>({type: 'RETAKE_SCREENSHOT', guideId, stepId});
}
