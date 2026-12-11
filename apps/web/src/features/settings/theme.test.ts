import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { installTheme, loadTheme, preferredLightTheme, saveTheme, useTheme } from './theme';

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.ogmTheme;
  delete document.documentElement.dataset.ogmInitialSurface;
});

it('defaults to dark and persists the chosen theme', () => {
  expect(loadTheme()).toBe('dark');
  saveTheme('light');
  expect(loadTheme()).toBe('light');
  expect(document.documentElement.dataset.ogmTheme).toBe('light');
  installTheme();
  expect(document.documentElement.dataset.ogmTheme).toBe('light');
});

it.each(['light', 'prism'])('applies the saved %s theme before the app and stylesheet', (theme) => {
  const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
  expect(html.indexOf('src="/theme-init.js"')).toBeGreaterThan(0);
  expect(html.indexOf('src="/theme-init.js"')).toBeLessThan(html.indexOf('src="/src/main.tsx"'));
  expect(html.indexOf('href="/src/glass-tokens.css"')).toBeGreaterThan(html.indexOf('src="/theme-init.js"'));
  expect(html.indexOf('href="/src/glass-tokens.css"')).toBeLessThan(html.indexOf('<style>'));
  const script = readFileSync(join(process.cwd(), 'public/theme-init.js'), 'utf8');
  localStorage.setItem('ogm.theme', theme);
  runInNewContext(script, { document, localStorage, location: { pathname: '/settings', hash: '' } });
  expect(document.documentElement.dataset.ogmTheme).toBe(theme);
  expect(document.documentElement.dataset.ogmInitialSurface).toBe('app');
  expect(html.replace(/\s+/g, ' ')).toContain(
    "[data-ogm-theme='prism'])[data-ogm-initial-surface='app'] #initial-title-poster img",
  );
});

it('restores Prism from storage and remembers its palette when dark is active', () => {
  saveTheme('prism');
  expect(loadTheme()).toBe('prism');
  installTheme();
  expect(document.documentElement.dataset.ogmTheme).toBe('prism');
  saveTheme('dark');
  expect(loadTheme()).toBe('dark');
  expect(preferredLightTheme()).toBe('prism');
});

it('retains the current theme between screens when storage is unavailable', () => {
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  const first = renderHook(() => useTheme());
  act(() => first.result.current[1]('prism'));
  act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'ogm.settings' })));
  expect(first.result.current[0]).toBe('prism');
  const second = renderHook(() => useTheme());
  expect(second.result.current[0]).toBe('prism');
  act(() => first.result.current[1]('dark'));
  act(() => second.result.current[1](preferredLightTheme()));
  expect(first.result.current[0]).toBe('prism');
  write.mockRestore();
});

it('reconciles a theme change that occurs before the hook subscribes', () => {
  const add = window.addEventListener.bind(window);
  const listen = vi.spyOn(window, 'addEventListener').mockImplementation((...args) => {
    if (args[0] === 'storage') document.documentElement.dataset.ogmTheme = 'light';
    return add(...args);
  });
  const { result } = renderHook(() => useTheme());
  expect(result.current[0]).toBe('light');
  listen.mockRestore();
});
