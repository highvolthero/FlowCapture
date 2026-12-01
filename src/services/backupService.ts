import {getAllGuides, importGuides} from '../storage/db';
import type {Guide} from '../types/guide';

export interface FlowCaptureBackup {
  app: 'FlowCapture';
  version: 1;
  exportedAt: number;
  guides: Guide[];
}

export async function exportWorkspaceBackup(): Promise<void> {
  const guides = await getAllGuides();
  const payload: FlowCaptureBackup = {
    app: 'FlowCapture',
    version: 1,
    exportedAt: Date.now(),
    guides,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  anchor.href = url;
  anchor.download = `flowcapture-backup-${dateStr}.json`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function importWorkspaceBackup(file: File): Promise<number> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<FlowCaptureBackup> | Guide[];
  const guides = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.guides)
      ? parsed.guides
      : null;

  if (!guides) {
    throw new Error('Invalid FlowCapture backup file.');
  }

  return importGuides(guides);
}
