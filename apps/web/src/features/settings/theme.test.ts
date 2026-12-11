import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { installTheme, loadTheme, saveTheme, useTheme } from './theme';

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

it('applies the saved theme in a blocking script before the app and stylesheet', () => {
  const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
  expect(html.indexOf('src="/theme-init.js"')).toBeGreaterThan(0);
  expect(html.indexOf('src="/theme-init.js"')).toBeLessThan(html.indexOf('src="/src/main.tsx"'));
  expect(html.indexOf('href="/src/glass-tokens.css"')).toBeGreaterThan(html.indexOf('src="/theme-init.js"'));
  expect(html.indexOf('href="/src/glass-tokens.css"')).toBeLessThan(html.indexOf('<style>'));
  const script = readFileSync(join(process.cwd(), 'public/theme-init.js'), 'utf8');
  localStorage.setItem('ogm.theme', 'light');
  runInNewContext(script, { document, localStorage, location: { pathname: '/settings', hash: '' } });
  expect(document.documentElement.dataset.ogmTheme).toBe('light');
  expect(document.documentElement.dataset.ogmInitialSurface).toBe('app');
  expect(html).toContain("html[data-ogm-theme='light'][data-ogm-initial-surface='app'] #initial-title-poster img");
});

it('retains the current theme between screens when storage is unavailable', () => {
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  const first = renderHook(() => useTheme());
  act(() => first.result.current[1]('light'));
  act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'ogm.settings' })));
  expect(first.result.current[0]).toBe('light');
  const second = renderHook(() => useTheme());
  expect(second.result.current[0]).toBe('light');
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
