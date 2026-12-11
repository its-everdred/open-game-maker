import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { afterEach, expect, it } from 'vitest';
import { installTheme, loadTheme, saveTheme } from './theme';

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.ogmTheme;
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
  const script = readFileSync(join(process.cwd(), 'public/theme-init.js'), 'utf8');
  localStorage.setItem('ogm.theme', 'light');
  runInNewContext(script, { document, localStorage });
  expect(document.documentElement.dataset.ogmTheme).toBe('light');
});
