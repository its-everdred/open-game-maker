import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { gm, tempDir } from './helpers.js';

const core = readFileSync(fileURLToPath(new URL('../../../skills/gm-core/SKILL.md', import.meta.url)), 'utf8');
const planning = readFileSync(
  fileURLToPath(new URL('../../../skills/gm-new-game/references/planning.md', import.meta.url)),
  'utf8',
);
const rows: Record<string, Record<string, RegExp[]>> = {
  healthy: {
    save: [/lower effort/i, /cheaper model/i, /paid generation.*ask/i],
    balanced: [/default effort/i, /default model/i, /paid generation.*within.*cap/i],
    best: [/strongest model/i, /high effort/i],
  },
  limited: {
    save: [/defer optional work/i, /paid generation.*gm decide/i],
    balanced: [/lower effort one step/i, /paid generation.*ask/i, /scope cuts.*gm decide/i],
    best: [/keep model/i, /paid generation.*ask/i],
  },
  critical: Object.fromEntries(['save', 'balanced', 'best'].map((preference) => [preference, [/wait.*reset/i]])),
  unknown: Object.fromEntries(
    ['save', 'balanced', 'best'].map((preference) => [preference, [/balanced.*model/i, /known cap/i]]),
  ),
};

function cell(document: string, level: string, preference: string): string {
  const row = document.split('\n').find((line) => line.toLowerCase().startsWith(`| ${level} |`));
  const column = ['save', 'balanced', 'best'].indexOf(preference) + 2;
  return row?.split('|')[column]?.trim() ?? '';
}

function fixture(level: string, preference: string): string {
  const cwd = tempDir('gm-energy-policy-');
  execFileSync('git', ['init', '-q'], { cwd });
  mkdirSync(join(cwd, '.gm/context'), { recursive: true });
  writeFileSync(
    join(cwd, '.gm/context/bundle.json'),
    JSON.stringify({
      v: 1,
      jobId: 'j1',
      gameId: 'g1',
      repo: 'everdred-games/gm-g1',
      kind: 'feature',
      skillPackVersion: '1.0.0',
      skillPackUrl: 'http://127.0.0.1:4000/internal/skills/1.0.0.tgz',
      gameContext: {
        title: 'Castle Run',
        family: 'chunky-low-poly',
        pov: 'iso',
        genre: 'platformer',
        multiplayer: false,
        paidApisDuringGameplay: false,
        branch: 'main',
        lockfilePath: 'assets.lock.json',
      },
      energy: { level, preference, windows: [], services: [], sources: [] },
    }),
  );
  return cwd;
}

describe('Energy conservation guidance', () => {
  for (const [level, preferences] of Object.entries(rows)) {
    for (const [preference, rules] of Object.entries(preferences)) {
      it(`${level} / ${preference} selects the same rule for agents and planners`, async () => {
        const result = await gm(['energy', '--json'], { cwd: fixture(level, preference) });
        expect(result.code).toBe(0);
        const energy = JSON.parse(result.out[0]!);
        const agentRule = cell(core, energy.level, energy.preference);
        expect(cell(planning, energy.level, energy.preference)).toBe(agentRule);
        for (const rule of rules) expect(agentRule).toMatch(rule);
      });
    }
  }

  it('retains the common paid-generation and quality safeguards', () => {
    for (const document of [core, planning]) {
      expect(document).toMatch(/save[^\n]*paid generation[^\n]*ask/i);
      expect(document).toMatch(/scope cuts?[^\n]*gm decide/i);
      expect(document).toMatch(/never (?:silently cut scope|cut scope silently)/i);
      expect(document).toMatch(/never lower (?:a )?quality gate/i);
      expect(document.replace(/\s+/g, ' ')).toMatch(
        /use `gm decide` and wait for explicit approval before the paid call/i,
      );
    }
  });
});
