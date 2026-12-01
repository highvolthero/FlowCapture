import type {Guide, Step} from '../types/guide';
import {generateAutoGuideTitle} from '../utils/instructionGenerator';
import {getWebsiteLabel} from '../utils/url';

const DB_NAME = 'flowcapture_db';
const DB_VERSION = 1;
const STORE_GUIDES = 'guides';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_GUIDES)) {
        const store = db.createObjectStore(STORE_GUIDES, {keyPath: 'id'});
        store.createIndex('updatedAt', 'updatedAt', {unique: false});
        store.createIndex('createdAt', 'createdAt', {unique: false});
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

function normalizeSteps(steps: Step[], guideId: string): Step[] {
  return [...steps]
    .sort((a, b) => a.order - b.order)
    .map((step, index) => ({
      ...step,
      guideId,
      order: index + 1,
      annotations: Array.isArray(step.annotations) ? step.annotations : [],
    }));
}

export async function getAllGuides(): Promise<Guide[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_GUIDES, 'readonly');
    const store = tx.objectStore(STORE_GUIDES);
    const req = store.getAll();
    req.onsuccess = () => {
      const guides = (req.result as Guide[]) || [];
      guides.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(guides);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to load guides'));
  });
}

export async function getGuide(id: string): Promise<Guide | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_GUIDES, 'readonly');
    const store = tx.objectStore(STORE_GUIDES);
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result as Guide | undefined);
    req.onerror = () => reject(req.error ?? new Error('Failed to load guide'));
  });
}

export async function saveGuide(guide: Guide): Promise<Guide> {
  const db = await openDatabase();
  const normalized: Guide = {
    ...guide,
    updatedAt: Date.now(),
    steps: normalizeSteps(guide.steps, guide.id),
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_GUIDES, 'readwrite');
    const store = tx.objectStore(STORE_GUIDES);
    const req = store.put(normalized);
    req.onsuccess = () => resolve(normalized);
    req.onerror = () => reject(req.error ?? new Error('Failed to save guide'));
  });
}

export async function createEmptyGuide(params?: Partial<Pick<Guide, 'title' | 'description' | 'website'>>): Promise<Guide> {
  const now = Date.now();
  const guide: Guide = {
    id: crypto.randomUUID(),
    title: params?.title?.trim() || 'Untitled Workflow Guide',
    description: params?.description?.trim() || '',
    website: params?.website || 'Local Workspace',
    createdAt: now,
    updatedAt: now,
    isFavourite: false,
    steps: [],
  };
  return saveGuide(guide);
}

export async function deleteGuide(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_GUIDES, 'readwrite');
    const store = tx.objectStore(STORE_GUIDES);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to delete guide'));
  });
}

export async function duplicateGuide(id: string): Promise<Guide | undefined> {
  const existing = await getGuide(id);
  if (!existing) {
    return undefined;
  }
  const newGuideId = crypto.randomUUID();
  const now = Date.now();
  const copy: Guide = {
    ...existing,
    id: newGuideId,
    title: `${existing.title} (Copy)`,
    createdAt: now,
    updatedAt: now,
    isFavourite: false,
    steps: existing.steps.map((step, index) => ({
      ...step,
      id: crypto.randomUUID(),
      guideId: newGuideId,
      order: index + 1,
      annotations: (step.annotations || []).map((ann) => ({
        ...ann,
        id: crypto.randomUUID(),
      })),
    })),
  };
  return saveGuide(copy);
}

export async function toggleFavouriteGuide(id: string): Promise<Guide | undefined> {
  const existing = await getGuide(id);
  if (!existing) {
    return undefined;
  }
  return saveGuide({
    ...existing,
    isFavourite: !existing.isFavourite,
  });
}

export async function appendOrCoalesceStep(
  guideId: string,
  newStep: Step,
  options: {coalesceGroupKey?: string} = {}
): Promise<Guide | undefined> {
  const existing = await getGuide(guideId);
  if (!existing) {
    return undefined;
  }

  const steps = [...existing.steps];
  const lastStep = steps[steps.length - 1];

  // Smart grouping: coalesce rapid consecutive input/scroll actions on the same target/group
  if (
    options.coalesceGroupKey &&
    lastStep &&
    lastStep.groupId === options.coalesceGroupKey &&
    lastStep.actionType === newStep.actionType &&
    newStep.timestamp - lastStep.timestamp < 8000
  ) {
    steps[steps.length - 1] = {
      ...lastStep,
      instruction: newStep.instruction,
      timestamp: newStep.timestamp,
      screenshot: newStep.screenshot || lastStep.screenshot,
      sensitiveDataRedacted: lastStep.sensitiveDataRedacted || newStep.sensitiveDataRedacted,
      annotations: newStep.annotations.length > 0 ? newStep.annotations : lastStep.annotations,
    };
  } else {
    steps.push({
      ...newStep,
      guideId,
      order: steps.length + 1,
    });
  }

  let title = existing.title;
  if (
    (!title || title === 'Untitled Workflow Guide' || title === 'Recording in progress…') &&
    (newStep.pageTitle || newStep.url)
  ) {
    title = generateAutoGuideTitle(newStep.pageTitle, newStep.url);
  }

  const website =
    existing.website === 'Local Workspace' || !existing.website
      ? getWebsiteLabel(newStep.url)
      : existing.website;

  return saveGuide({
    ...existing,
    title,
    website,
    steps,
  });
}

export async function replaceStepScreenshot(
  guideId: string,
  stepId: string,
  screenshot: string
): Promise<Guide | undefined> {
  const existing = await getGuide(guideId);
  if (!existing) {
    return undefined;
  }
  const steps = existing.steps.map((step) =>
    step.id === stepId
      ? {
          ...step,
          screenshot,
          cropRect: undefined,
        }
      : step
  );
  return saveGuide({...existing, steps});
}

export async function clearAllGuides(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_GUIDES, 'readwrite');
    const store = tx.objectStore(STORE_GUIDES);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to clear database'));
  });
}

export async function importGuides(incoming: Guide[]): Promise<number> {
  let count = 0;
  for (const item of incoming) {
    if (!item || typeof item.title !== 'string' || !Array.isArray(item.steps)) {
      continue;
    }
    const id = typeof item.id === 'string' && item.id ? item.id : crypto.randomUUID();
    const now = Date.now();
    await saveGuide({
      id,
      title: item.title || 'Imported Guide',
      description: typeof item.description === 'string' ? item.description : '',
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : now,
      updatedAt: now,
      website: typeof item.website === 'string' ? item.website : 'Imported',
      isFavourite: Boolean(item.isFavourite),
      steps: item.steps.map((s, idx) => ({
        ...s,
        id: typeof s.id === 'string' && s.id ? s.id : crypto.randomUUID(),
        guideId: id,
        order: idx + 1,
        annotations: Array.isArray(s.annotations) ? s.annotations : [],
        sensitiveDataRedacted: Boolean(s.sensitiveDataRedacted),
      })),
    });
    count += 1;
  }
  return count;
}
