import {useCallback, useEffect, useState} from 'react';
import {getSettings, saveSettings, subscribeStorageChanges} from '../storage/chromeStorage';
import {DEFAULT_SETTINGS, type AppSettings, type ThemeMode} from '../types/settings';

function applyThemeClass(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export function useSettings() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let mounted = true;
    getSettings().then((s) => {
      if (!mounted) return;
      setSettings(s);
      applyThemeClass(s.theme);
      setLoaded(true);
    });

    const unsub = subscribeStorageChanges({
      onSettings: (updated) => {
        setSettings(updated);
        applyThemeClass(updated.theme);
      },
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = {...prev, ...patch};
      applyThemeClass(next.theme);
      void saveSettings(next);
      return next;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setSettings((prev) => {
      const nextTheme: ThemeMode = prev.theme === 'dark' ? 'light' : 'dark';
      const next = {...prev, theme: nextTheme};
      applyThemeClass(nextTheme);
      void saveSettings(next);
      return next;
    });
  }, []);

  return {settings, loaded, updateSettings, toggleTheme};
}
