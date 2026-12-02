import type {ActionType, ElementBounds} from './guide';
import type {AppSettings, RecordingSession} from './settings';

export interface CapturedEventPayload {
  actionType: ActionType;
  url: string;
  pageTitle: string;
  timestamp: number;
  elementLabel: string;
  elementType: string;
  elementSelector: string;
  elementBounds?: ElementBounds;
  containerContext?: string;
  valuePreview?: string;
  sensitiveDataRedacted: boolean;
  checked?: boolean;
  selectedOptionText?: string;
  scrollDirection?: 'up' | 'down';
  groupKey?: string;
}

export type RuntimeMessage =
  | {type: 'GET_SESSION'}
  | {type: 'START_RECORDING'; tabId?: number}
  | {type: 'PAUSE_RECORDING'}
  | {type: 'RESUME_RECORDING'}
  | {type: 'STOP_RECORDING'; openDashboard?: boolean}
  | {type: 'OPEN_DASHBOARD'; guideId?: string; section?: 'settings' | 'feedback'}
  | {type: 'CAPTURE_EVENT'; payload: CapturedEventPayload}
  | {type: 'RETAKE_SCREENSHOT'; guideId: string; stepId: string}
  | {type: 'SESSION_UPDATED'; session: RecordingSession}
  | {type: 'SETTINGS_UPDATED'; settings: AppSettings}
  | {type: 'GUIDE_UPDATED'; guideId: string}
  | {type: 'HIDE_WIDGET'}
  | {type: 'SHOW_WIDGET'}
  | {type: 'PING_CONTENT'};

export interface RuntimeResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}
