import type {ExportFormat} from './guide';

export type ThemeMode = 'light' | 'dark';

export interface AppSettings {
  theme: ThemeMode;
  captureScrolls: boolean;
  groupRelatedActions: boolean;
  deduplicateScreenshots: boolean;
  autoRedactSensitive: boolean;
  autoBlurSensitiveFields: boolean;
  screenshotQuality: number; // 0.65..0.95 JPEG quality
  defaultExportFormat: ExportFormat;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  captureScrolls: true,
  groupRelatedActions: true,
  deduplicateScreenshots: true,
  autoRedactSensitive: true,
  autoBlurSensitiveFields: true,
  screenshotQuality: 0.75,
  defaultExportFormat: 'pdf',
};

export type RecordingStatus = 'idle' | 'recording' | 'paused';

export interface RecordingSession {
  status: RecordingStatus;
  activeGuideId: string | null;
  activeTabId: number | null;
  startedAt: number | null;
  pausedAt: number | null;
  accumulatedPausedMs: number;
  stepCount: number;
  lastCaptureAt: number;
  lastUrl: string;
  lastTitle: string;
}

export const IDLE_SESSION: RecordingSession = {
  status: 'idle',
  activeGuideId: null,
  activeTabId: null,
  startedAt: null,
  pausedAt: null,
  accumulatedPausedMs: 0,
  stepCount: 0,
  lastCaptureAt: 0,
  lastUrl: '',
  lastTitle: '',
};
