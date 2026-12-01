import {DEFAULT_SETTINGS, IDLE_SESSION, type AppSettings, type RecordingSession} from '../types/settings';

const SETTINGS_KEY = 'flowcapture_settings';
const SESSION_KEY = 'flowcapture_session';

export function isExtensionRuntime(): boolean {
  return typeof chrome !== 'undefined' && typeof chrome.runtime !== 'undefined' && Boolean(chrome.runtime.id);
}

function hasChromeStorage(): boolean {
  return isExtensionRuntime() && typeof chrome.storage !== 'undefined' && Boolean(chrome.storage.local);
}

export async function getSettings(): Promise<AppSettings> {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(SETTINGS_KEY);
    return {...DEFAULT_SETTINGS, ...(result[SETTINGS_KEY] as Partial<AppSettings> | undefined)};
  }
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return {...DEFAULT_SETTINGS};
    return {...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>)};
  } catch {
    return {...DEFAULT_SETTINGS};
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.set({[SETTINGS_KEY]: settings});
    return;
  }
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent('flowcapture:settings', {detail: settings}));
  } catch {
    // Ignore storage quota issues in web mode
  }
}

export async function getSession(): Promise<RecordingSession> {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(SESSION_KEY);
    return {...IDLE_SESSION, ...(result[SESSION_KEY] as Partial<RecordingSession> | undefined)};
  }
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return {...IDLE_SESSION};
    return {...IDLE_SESSION, ...(JSON.parse(raw) as Partial<RecordingSession>)};
  } catch {
    return {...IDLE_SESSION};
  }
}

export async function saveSession(session: RecordingSession): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.set({[SESSION_KEY]: session});
    return;
  }
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    window.dispatchEvent(new CustomEvent('flowcapture:session', {detail: session}));
  } catch {
    // Ignore
  }
}

export function subscribeStorageChanges(callbacks: {
  onSession?: (session: RecordingSession) => void;
  onSettings?: (settings: AppSettings) => void;
}): () => void {
  if (hasChromeStorage()) {
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName !== 'local') return;
      if (changes[SESSION_KEY] && callbacks.onSession) {
        callbacks.onSession({
          ...IDLE_SESSION,
          ...(changes[SESSION_KEY].newValue as Partial<RecordingSession> | undefined),
        });
      }
      if (changes[SETTINGS_KEY] && callbacks.onSettings) {
        callbacks.onSettings({
          ...DEFAULT_SETTINGS,
          ...(changes[SETTINGS_KEY].newValue as Partial<AppSettings> | undefined),
        });
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }

  const onSessionEvent = (e: Event) => {
    const custom = e as CustomEvent<RecordingSession>;
    callbacks.onSession?.(custom.detail);
  };
  const onSettingsEvent = (e: Event) => {
    const custom = e as CustomEvent<AppSettings>;
    callbacks.onSettings?.(custom.detail);
  };
  window.addEventListener('flowcapture:session', onSessionEvent);
  window.addEventListener('flowcapture:settings', onSettingsEvent);
  return () => {
    window.removeEventListener('flowcapture:session', onSessionEvent);
    window.removeEventListener('flowcapture:settings', onSettingsEvent);
  };
}
