import {useCallback, useEffect, useState} from 'react';
import {
  clearAllGuides,
  createEmptyGuide,
  deleteGuide,
  duplicateGuide,
  getAllGuides,
  saveGuide,
  toggleFavouriteGuide,
} from '../storage/db';
import type {Guide} from '../types/guide';

export function useGuides(includeScreenshots = true) {
  const [guides, setGuides] = useState<Guide[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const list = await getAllGuides({includeScreenshots});
      setGuides(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load saved guides.');
    } finally {
      setLoading(false);
    }
  }, [includeScreenshots]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const createManualGuide = useCallback(async (title?: string) => {
    const created = await createEmptyGuide({
      title: title || 'New Process Guide',
      website: 'Manual Guide',
    });
    setGuides((prev) => [created, ...prev]);
    return created;
  }, []);

  const persistGuide = useCallback(async (guide: Guide) => {
    const saved = await saveGuide(guide);
    setGuides((prev) => {
      const exists = prev.some((g) => g.id === saved.id);
      const next = exists ? prev.map((g) => (g.id === saved.id ? saved : g)) : [saved, ...prev];
      return next.sort((a, b) => b.updatedAt - a.updatedAt);
    });
    return saved;
  }, []);

  const removeGuide = useCallback(async (id: string) => {
    await deleteGuide(id);
    setGuides((prev) => prev.filter((g) => g.id !== id));
  }, []);

  const copyGuide = useCallback(async (id: string) => {
    const cloned = await duplicateGuide(id);
    if (cloned) {
      setGuides((prev) => [cloned, ...prev]);
    }
    return cloned;
  }, []);

  const toggleFavourite = useCallback(async (id: string) => {
    const updated = await toggleFavouriteGuide(id);
    if (updated) {
      setGuides((prev) => prev.map((g) => (g.id === id ? updated : g)));
    }
    return updated;
  }, []);

  const wipeAllGuides = useCallback(async () => {
    await clearAllGuides();
    setGuides([]);
  }, []);

  return {
    guides,
    loading,
    error,
    refresh,
    createManualGuide,
    persistGuide,
    removeGuide,
    copyGuide,
    toggleFavourite,
    wipeAllGuides,
  };
}
