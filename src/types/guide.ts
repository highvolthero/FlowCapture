export type ActionType =
  | 'click'
  | 'input'
  | 'select'
  | 'checkbox'
  | 'radio'
  | 'submit'
  | 'navigate'
  | 'scroll'
  | 'manual';

export type AnnotationType = 'arrow' | 'highlight' | 'blur' | 'text';

export interface AnnotationCoordinates {
  /** Normalized 0..1 relative to cropped/displayed image width */
  x: number;
  /** Normalized 0..1 relative to cropped/displayed image height */
  y: number;
  /** Normalized width (highlight, blur) */
  width?: number;
  /** Normalized height (highlight, blur) */
  height?: number;
  /** Normalized end X (arrow) */
  x2?: number;
  /** Normalized end Y (arrow) */
  y2?: number;
}

export interface Annotation {
  id: string;
  type: AnnotationType;
  coordinates: AnnotationCoordinates;
  colour: string;
  content?: string;
}

export interface CropRect {
  /** Normalized 0..1 */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ElementBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  viewportWidth: number;
  viewportHeight: number;
}

export interface Step {
  id: string;
  guideId: string;
  order: number;
  actionType: ActionType;
  instruction: string;
  notes?: string;
  screenshot?: string;
  cropRect?: CropRect;
  url: string;
  pageTitle: string;
  timestamp: number;
  elementLabel: string;
  elementType: string;
  elementSelector?: string;
  elementBounds?: ElementBounds;
  annotations: Annotation[];
  sensitiveDataRedacted: boolean;
  groupId?: string;
}

export interface Guide {
  id: string;
  title: string;
  description: string;
  createdAt: number;
  updatedAt: number;
  website: string;
  isFavourite: boolean;
  steps: Step[];
}

export type ExportFormat = 'pdf' | 'html' | 'markdown';
