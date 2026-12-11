import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { CommandError } from '../command.js';
import { SCREEN } from './screens.js';

export const APP_INVENTORY = 'apps/web/design-parity/screens.json';

export type AppScreen = {
  source: string;
  route: string;
  fixture: string;
  implementation: string[];
  resources: string[];
  viewports?: string[];
  parts?: Record<string, { design: string; live: string }>;
};

type Inventory = Record<string, unknown>;

function parse(text: string): Inventory {
  const value: unknown = JSON.parse(text);
  if (!value || typeof value !== 'object' || !('screens' in value))
    throw new CommandError('invalid app screen inventory');
  const screens = value.screens;
  if (!screens || typeof screens !== 'object' || Array.isArray(screens)) throw new CommandError('invalid app screens');
  return screens as Inventory;
}

function workspacePath(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    !isAbsolute(value) &&
    !value.includes('\\') &&
    !value.split('/').some((segment) => segment === '..' || segment === '.')
  );
}

/** Screens without a source are deliberately ignored; an incomplete designed screen is an error. */
export function appScreens(root: string): Record<string, AppScreen> {
  const path = resolve(root, APP_INVENTORY);
  if (!existsSync(path)) return {};
  const screens = parse(readFileSync(path, 'utf8'));
  const result: Record<string, AppScreen> = {};
  for (const [name, value] of Object.entries(screens)) {
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new CommandError(`invalid app screen: ${name}`);
    const entry = value as Partial<AppScreen>;
    if (!entry.source) continue;
    if (
      !SCREEN.test(name) ||
      !workspacePath(entry.source) ||
      typeof entry.route !== 'string' ||
      !entry.route.startsWith('/') ||
      entry.route.startsWith('//') ||
      entry.route.includes('\\') ||
      [...entry.route].some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127) ||
      typeof entry.fixture !== 'string' ||
      !entry.fixture ||
      !Array.isArray(entry.implementation) ||
      !entry.implementation.length ||
      !entry.implementation.every(workspacePath) ||
      !Array.isArray(entry.resources) ||
      !entry.resources.every(workspacePath)
    )
      throw new CommandError(`invalid app screen: ${name}`);
    result[name] = entry as AppScreen;
  }
  return result;
}

/** Select entries individually so unrelated changes to the inventory do not run every screen. */
export function touchedAppScreens(root: string, base: string): { app: true; screen: string }[] {
  const screens = appScreens(root);
  const changed = execFileSync('git', ['diff', '--name-only', '-z', base, 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
  })
    .split('\0')
    .filter(Boolean);
  let before: Inventory = {};
  if (changed.includes(APP_INVENTORY)) {
    try {
      const text = execFileSync('git', ['show', `${base}:${APP_INVENTORY}`], {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      before = parse(text);
    } catch (error) {
      // A newly introduced inventory has no base entry. Malformed JSON must not hide selection errors.
      if (!(error instanceof Error) || !('status' in error)) throw error;
    }
  }
  const matches = (path: string, declared: string) =>
    path === declared || (declared.endsWith('/') && path.startsWith(declared));
  return Object.entries(screens)
    .filter(([name, entry]) => {
      if (changed.includes(APP_INVENTORY) && JSON.stringify(before[name]) !== JSON.stringify(entry)) return true;
      return changed.some((path) =>
        [entry.source, ...entry.resources, ...entry.implementation].some((declared) => matches(path, declared)),
      );
    })
    .map(([screen]) => ({ app: true as const, screen }))
    .sort((a, b) => a.screen.localeCompare(b.screen));
}
