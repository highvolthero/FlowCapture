import type {Guide, Step} from '../types/guide';
import {generateAutoGuideTitle} from '../utils/instructionGenerator';
import {getWebsiteLabel} from '../utils/url';

const DB_NAME = 'flowcapture_db';
const DB_VERSION = 2;
const STORE_GUIDES = 'guides';
const STORE_SCREENSHOTS = 'screenshots';

interface ScreenshotRecord {
  stepId: string;
  guideId: string;
  dataUrl: string;
}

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
      if (!db.objectStoreNames.contains(STORE_SCREENSHOTS)) {
        const shots = db.createObjectStore(STORE_SCREENSHOTS, {keyPath: 'stepId'});
        shots.createIndex('guideId', 'guideId', {unique: false});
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

function stripScreenshotsFromGuide(guide: Guide): {
  lightweightGuide: Guide;
  screenshotRecords: ScreenshotRecord[];
} {
  const screenshotRecords: ScreenshotRecord[] = [];
  const lightweightSteps = guide.steps.map((step) => {
    if (step.screenshot) {
      screenshotRecords.push({
        stepId: step.id,
        guideId: guide.id,
        dataUrl: step.screenshot,
      });
    }
    return {
      ...step,
      screenshot: undefined,
    };
  });
  return {
    lightweightGuide: {...guide, steps: lightweightSteps},
    screenshotRecords,
  };
}

function hydrateGuide(guide: Guide, shotMap: Map<string, string>): Guide {
  return {
    ...guide,
    steps: (guide.steps || []).map((step) => ({
      ...step,
      screenshot: step.screenshot || shotMap.get(step.id),
    })),
  };
}

export async function getAllGuides(options: {includeScreenshots?: boolean} = {}): Promise<Guide[]> {
  const includeScreenshots = options.includeScreenshots ?? true;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const stores = includeScreenshots ? [STORE_GUIDES, STORE_SCREENSHOTS] : [STORE_GUIDES];
    const tx = db.transaction(stores, 'readonly');
    const guidesReq = tx.objectStore(STORE_GUIDES).getAll();
    const shotsReq = includeScreenshots ? tx.objectStore(STORE_SCREENSHOTS).getAll() : null;

    tx.oncomplete = () => {
      const guides = (guidesReq.result as Guide[]) || [];
      if (!includeScreenshots || !shotsReq) {
        guides.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(guides);
        return;
      }
      const shots = (shotsReq.result as ScreenshotRecord[]) || [];
      const shotMap = new Map<string, string>();
      for (const rec of shots) {
        shotMap.set(rec.stepId, rec.dataUrl);
      }
      const hydrated = guides.map((g) => hydrateGuide(g, shotMap));
      hydrated.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(hydrated);
    };
    tx.onerror = () => reject(tx.error ?? new Error('Failed to load guides'));
  });
}

export async function getGuide(id: string): Promise<Guide | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_GUIDES, STORE_SCREENSHOTS], 'readonly');
    const guideReq = tx.objectStore(STORE_GUIDES).get(id);
    const shotsReq = tx.objectStore(STORE_SCREENSHOTS).index('guideId').getAll(id);

    tx.oncomplete = () => {
      const guide = guideReq.result as Guide | undefined;
      if (!guide) {
        resolve(undefined);
        return;
      }
      const shots = (shotsReq.result as ScreenshotRecord[]) || [];
      const shotMap = new Map<string, string>();
      for (const rec of shots) {
        shotMap.set(rec.stepId, rec.dataUrl);
      }
      resolve(hydrateGuide(guide, shotMap));
    };
    tx.onerror = () => reject(tx.error ?? new Error('Failed to load guide'));
  });
}

export async function saveGuide(guide: Guide): Promise<Guide> {
  const db = await openDatabase();
  const normalized: Guide = {
    ...guide,
    updatedAt: Date.now(),
    steps: normalizeSteps(guide.steps, guide.id),
  };
  const {lightweightGuide, screenshotRecords} = stripScreenshotsFromGuide(normalized);

  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_GUIDES, STORE_SCREENSHOTS], 'readwrite');
    tx.objectStore(STORE_GUIDES).put(lightweightGuide);

    const shotsStore = tx.objectStore(STORE_SCREENSHOTS);
    const existingShotsReq = shotsStore.index('guideId').getAllKeys(guide.id);
    existingShotsReq.onsuccess = () => {
      const keepIds = new Set(screenshotRecords.map((r) => r.stepId));
      const existingKeys = (existingShotsReq.result as string[]) || [];
      for (const key of existingKeys) {
        if (!keepIds.has(key)) {
          shotsStore.delete(key);
        }
      }
      for (const rec of screenshotRecords) {
        shotsStore.put(rec);
      }
    };

    tx.oncomplete = () => resolve(normalized);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save guide'));
  });
}

export async function createEmptyGuide(
  params?: Partial<Pick<Guide, 'title' | 'description' | 'website'>>
): Promise<Guide> {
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
    const tx = db.transaction([STORE_GUIDES, STORE_SCREENSHOTS], 'readwrite');
    tx.objectStore(STORE_GUIDES).delete(id);
    const shotsStore = tx.objectStore(STORE_SCREENSHOTS);
    const keysReq = shotsStore.index('guideId').getAllKeys(id);
    keysReq.onsuccess = () => {
      for (const key of (keysReq.result as string[]) || []) {
        shotsStore.delete(key);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete guide'));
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

/**
 * Fast O(1) incremental step append during live recording:
 * reads/writes ONLY the lightweight guide metadata + single step screenshot.
 */
export async function appendOrCoalesceStep(
  guideId: string,
  newStep: Step,
  options: {coalesceGroupKey?: string} = {}
): Promise<Guide | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_GUIDES, STORE_SCREENSHOTS], 'readwrite');
    const guidesStore = tx.objectStore(STORE_GUIDES);
    const shotsStore = tx.objectStore(STORE_SCREENSHOTS);
    const guideReq = guidesStore.get(guideId);

    let resultGuide: Guide | undefined;

    guideReq.onsuccess = () => {
      const existing = guideReq.result as Guide | undefined;
      if (!existing) {
        return;
      }

      const steps = [...(existing.steps || [])];
      const lastStep = steps[steps.length - 1];
      let targetStepId = newStep.id;

      if (
        options.coalesceGroupKey &&
        lastStep &&
        lastStep.groupId === options.coalesceGroupKey &&
        lastStep.actionType === newStep.actionType &&
        newStep.timestamp - lastStep.timestamp < 8000
      ) {
        targetStepId = lastStep.id;
        steps[steps.length - 1] = {
          ...lastStep,
          instruction: newStep.instruction,
          timestamp: newStep.timestamp,
          screenshot: undefined,
          sensitiveDataRedacted: lastStep.sensitiveDataRedacted || newStep.sensitiveDataRedacted,
          annotations: newStep.annotations.length > 0 ? newStep.annotations : lastStep.annotations,
        };
      } else {
        steps.push({
          ...newStep,
          screenshot: undefined,
          guideId,
          order: steps.length + 1,
        });
      }

      if (newStep.screenshot) {
        shotsStore.put({
          stepId: targetStepId,
          guideId,
          dataUrl: newStep.screenshot,
        } satisfies ScreenshotRecord);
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

      resultGuide = {
        ...existing,
        title,
        website,
        updatedAt: Date.now(),
        steps,
      };
      guidesStore.put(resultGuide);
    };

    tx.oncomplete = () => resolve(resultGuide);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to append step'));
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
    const tx = db.transaction([STORE_GUIDES, STORE_SCREENSHOTS], 'readwrite');
    tx.objectStore(STORE_GUIDES).clear();
    tx.objectStore(STORE_SCREENSHOTS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to clear database'));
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
