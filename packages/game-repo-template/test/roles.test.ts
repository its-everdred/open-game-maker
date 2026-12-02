import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { WORKSPACE_ROOT } from '../src/files.js';
import { parseRoles, readRoles, skillsConfig } from '../src/index.js';

/* #656, Kevin 2026-11-08: role labels decide which skills aiur inlines at the start of a game ticket, so the mapping
   has one source (gm-core's roles.md) and every config is derived from it, never retyped. */
describe('ticket roles', () => {
  it('reads the role table Kevin set from gm-core/references/roles.md', () => {
    const byLabel = Object.fromEntries(readRoles().map((role) => [role.label, role.skills]));
    expect(byLabel).toEqual({
      'role:visual': ['gm-core', 'gm-verify', 'gm-ui-hud', 'gm-image-mock', 'gm-dream-loop'],
      'role:3d': ['gm-core', 'gm-3d', 'gm-reference-qa', 'gm-verify'],
      'role:gameplay': [
        'gm-core',
        'gm-input',
        'gm-verify',
        'gm-qa',
        'gm-map-inspiration',
        'gm-game-feel',
        'gm-playtest',
      ],
      'role:combat': ['gm-core', 'gm-combat', 'gm-game-feel', 'gm-input', 'gm-editor-tuning', 'gm-verify', 'gm-qa'],
      'role:progression': ['gm-core', 'gm-progression', 'gm-editor-tuning', 'gm-playtest', 'gm-qa'],
      'role:setting': ['gm-core', 'gm-map-inspiration', 'gm-level-design', 'gm-assets', 'gm-design-loop', 'gm-verify'],
      'role:audio': ['gm-core', 'gm-audio', 'gm-voiceover'],
      'role:concept': ['gm-core', 'gm-design-mock', 'gm-image-mock', 'gm-assets', 'gm-verify'],
      'role:sprite': ['gm-core', 'gm-sprite-animation', 'gm-asset-variants', 'gm-verify'],
      'role:ui': ['gm-core', 'gm-ui-hud', 'gm-input', 'gm-verify'],
      'role:vfx': ['gm-core', 'gm-vfx', 'gm-performance', 'gm-verify'],
      'role:qa': ['gm-core', 'gm-qa', 'gm-verify', 'gm-playtest'],
      'role:multiplayer': ['gm-core', 'gm-multiplayer-ready', 'gm-qa'],
      'role:game-design': ['gm-core', 'gm-new-game-design', 'gm-new-game-plan', 'gm-image-mock', 'gm-scope-options'],
      'role:assets': [
        'gm-core',
        'gm-verify',
        'gm-asset-variants',
        'gm-pack-adapter',
        'gm-asset-showcase',
        'gm-dream-loop',
      ],
    });
  });

  it('fits every role, with its game label and set skill, within the preload limit', () => {
    /* 2026-12-02 skills overhaul: each design track's skill is inlined by its role, so a role that outgrows the preload
       budget would silently start a worker without part of its mandatory set. */
    const limit = skillsConfig(readRoles()).preload_max_bytes;
    const bytes = (skill: string) => readFileSync(join(WORKSPACE_ROOT, 'skills', skill, 'SKILL.md')).byteLength;
    for (const role of readRoles()) {
      const size = [...new Set([...role.skills, 'gm-design-review', 'gm-set-smallscaleint'])].reduce(
        (total, skill) => total + bytes(skill),
        0,
      );
      expect(size, role.label).toBeLessThanOrEqual(limit);
    }
  });

  it('names only skills the platform pack ships, so a mandatory skill can never be missing at dispatch', () => {
    for (const role of readRoles())
      for (const skill of role.skills) expect(existsSync(join(WORKSPACE_ROOT, 'skills', skill, 'SKILL.md'))).toBe(true);
    const config = skillsConfig(readRoles());
    for (const label of ['lane:creative', 'lane:clone', 'phase:mock', 'build-lane:web'])
      for (const skill of config.by_label[label]!)
        expect(existsSync(join(WORKSPACE_ROOT, 'skills', skill, 'SKILL.md'))).toBe(true);
  });

  it('fits the setting skills and each game set within the preload limit', () => {
    const setting = readRoles().find((role) => role.label === 'role:setting')!;
    for (const set of ['gm-set-smallscaleint', 'gm-set-kaykit', 'gm-set-limezu-modern']) {
      const size = [...new Set([...setting.skills, set])].reduce(
        (total, skill) => total + readFileSync(join(WORKSPACE_ROOT, 'skills', skill, 'SKILL.md')).byteLength,
        0,
      );
      expect(size).toBeLessThanOrEqual(skillsConfig(readRoles()).preload_max_bytes);
    }
  });

  it('maps game:<slug> to gm-core and the set skill from gm.lock.json, before the roles', () => {
    const config = skillsConfig(parseRoles('| `role:qa` | play | gm-core, gm-qa |'), [
      { slug: 'castle', set: 'kaykit' },
      { slug: 'bare' },
    ]);
    expect(config.by_label).toEqual({
      'game:bare': ['gm-core', 'gm-design-review'],
      'game:castle': ['gm-core', 'gm-design-review', 'gm-set-kaykit'],
      'role:qa': ['gm-core', 'gm-qa'],
      'phase:mock': ['gm-design-loop', 'gm-design-review', 'gm-design-mock', 'gm-image-mock'],
      'phase:prototype': ['gm-design-loop', 'gm-design-review', 'gm-design-prototype'],
      'phase:build': ['gm-design-loop', 'gm-design-review', 'gm-design-implement'],
      'phase:polish': ['gm-design-loop', 'gm-design-review', 'gm-design-implement'],
      'lane:creative': ['gm-design-loop', 'gm-design-review'],
      'lane:clone': ['gm-sprite-forge', 'gm-verify'],
      'build-lane:web': ['gm-glass'],
    });
    expect(config.preload_max_bytes).toBe(98304);
  });

  it('gives every game ticket and every ladder step the creator-review contract without the worker asking', () => {
    /* Kevin 2026-12-02: coding agents inherit how reviews work automatically; a worker that never loaded it asked
       rules questions with no play link and left verdicts unread. Any game ticket can owe the creator a round. */
    const config = skillsConfig(parseRoles('| `role:gameplay` | rules | gm-core, gm-input |'), [{ slug: 'castle' }]);
    for (const label of [
      'game:castle',
      'phase:mock',
      'phase:prototype',
      'phase:build',
      'phase:polish',
      'lane:creative',
    ])
      expect(config.by_label[label]).toContain('gm-design-review');
  });

  it('refuses a table with no roles, a duplicate role or a role with no skills', () => {
    expect(() => parseRoles('# nothing here')).toThrow('no role:* rows');
    expect(() => parseRoles('| `role:qa` | a | gm-qa |\n| `role:qa` | b | gm-qa |')).toThrow('listed twice');
    expect(() => parseRoles('| `role:qa` | a | , |')).toThrow('no mandatory skills');
  });
});
