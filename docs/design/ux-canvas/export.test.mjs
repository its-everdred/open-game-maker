import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** @param {string} name */
const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const readme = read('README.md');
const signoff = read('signoff.md');
const gaps = read('gaps.md');

describe('canvas implementation handoff', () => {
  it('identifies the same current export in the README and signoff', () => {
    const version = readme.match(/Re-exported \d{4}-\d{2}-\d{2} from version (\S+)/)?.[1];
    const signoffVersion = signoff.match(/canvas export \(version (\S+)\)/)?.[1];

    expect(version).toBeDefined();
    expect(signoffVersion).toBe(version);
  });

  it('points the VoiceLive and New Game gap rows to their held designs', () => {
    const rows = gaps.split('\n');
    const voice = rows.find((row) => row.startsWith('| VoiceLive |'));
    const newGame = rows.find((row) => row.startsWith('| NgGenre, NgLook |'));

    expect(voice).toContain('VoiceLiveFull');
    expect(voice).toContain('#2617');
    for (const artboard of ['NgVibe', 'NgWorld', 'NgPlayers']) {
      expect(newGame).toContain(artboard);
    }
  });

  it('records the estimate release on the shared composer signoff row', () => {
    const composer = signoff.split('\n').find((row) => row.startsWith('| ChatComposer'));

    expect(composer).toContain('#2622');
    expect(composer).toContain('implementation authorised now');
  });

  it('records the wave 4 user-list approvals', () => {
    const rows = signoff.split('\n');
    const access = rows.find((row) => row.startsWith('| Access, AccessLandscape |'));
    const components = rows.find((row) => row.startsWith('| Tokens, Components |'));

    expect(access).toBeDefined();
    expect(access).toContain('signed off (#2583, wave 4');
    expect(components).toContain('Components user list signed off (#2583, wave 4');
  });

  it('lists cloud saves only under its released design', () => {
    const saves = gaps.split('\n').filter((row) => /^\| Saves[, ]/.test(row));

    expect(saves).toHaveLength(1);
    expect(saves[0]).toContain('Saves, SavesSlot, SavesLandscape, SavesDesktop');
    expect(saves[0]).toContain('| missing | #2618 |');
  });

  it('records the released Resources header across the gap and signoff tables', () => {
    const resourcesGap = gaps.split('\n').find((row) => row.startsWith('| ResourcesDesktop,'));
    const resourcesSignoff = signoff.split('\n').find((row) => /^\| Resources(?:,| \()/.test(row));

    for (const row of [resourcesGap, resourcesSignoff]) {
      expect(row).not.toMatch(/header A or B/i);
      expect(row).toContain('header A');
      expect(row).toContain('menu orb');
    }
  });

  it('records the separate #2664 verdicts and the updated export entry point', () => {
    const exportRows = signoff.split('\n').filter((row) => row.startsWith('| Export'));
    const approved = exportRows.find((row) => row.includes('ExportCheckLandscape'));
    const blocked = exportRows.find((row) => row.startsWith('| ExportBlocked |'));
    const desktop = exportRows.find((row) => row.includes('ExportCheckDesktop'));

    expect(approved).toContain('signed off');
    expect(blocked).toContain('needs changes');
    expect(blocked).toContain('personal use');
    expect(desktop).toContain('awaiting review');
    expect(gaps).toContain('game-selection settings cog or top-level menu settings');
  });
});
