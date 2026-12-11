import { useEffect, useState } from 'react';

/* Dark or light app chrome (core #2489). Dark is the default; the choice is kept on this device and applied to <html>
   as data-ogm-theme, which switches every glass and page token at once. */
export type Theme = 'dark' | 'light';

const STORAGE_KEY = 'ogm.theme';
const EVENT = 'ogm:theme';

export function loadTheme(storage?: Storage): Theme {
  try {
    return (storage ?? localStorage).getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function applyTheme(theme: Theme): void {
  document.documentElement.dataset.ogmTheme = theme;
}

function currentTheme(): Theme {
  const current = document.documentElement.dataset.ogmTheme;
  return current === 'light' || current === 'dark' ? current : loadTheme();
}

export function saveTheme(theme: Theme, storage?: Storage): void {
  try {
    (storage ?? localStorage).setItem(STORAGE_KEY, theme);
  } catch {
    // Device storage is optional; the theme still applies for this visit.
  }
  applyTheme(theme);
  window.dispatchEvent(new CustomEvent<Theme>(EVENT, { detail: theme }));
}

/** Apply the saved theme before the first render, and follow changes made in other tabs. */
export function installTheme(): void {
  applyTheme(loadTheme());
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY || event.key === null) applyTheme(loadTheme());
  });
}

export function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(currentTheme);
  useEffect(() => {
    const sync = (event: Event) => {
      if (event instanceof StorageEvent && event.key !== STORAGE_KEY && event.key !== null) return;
      setTheme(
        event instanceof CustomEvent && (event.detail === 'light' || event.detail === 'dark')
          ? event.detail
          : loadTheme(),
      );
    };
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    setTheme(currentTheme());
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return [theme, saveTheme];
}
