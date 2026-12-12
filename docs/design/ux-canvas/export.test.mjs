import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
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

  it.each([
    ['Access, AccessLandscape', 'prod layout, canvas user list'],
    ['Settings', 'prod layout, canvas header and touch-side control'],
    [
      'Admin, Users, UsersInvite, UserType, UsersLandscape',
      'canvas People, Users, Invite and User Type, prod Admin desktop shell',
    ],
  ])('records the approved layout and component picks for %s', (artboards, pick) => {
    const row = gaps.split('\n').find((line) => line.startsWith(`| ${artboards} |`));

    expect(row?.split('|')[5]?.trim()).toBe(pick);
  });

  it('lists cloud saves only under its released design', () => {
    const saves = gaps.split('\n').filter((row) => /^\| Saves[, ]/.test(row));

    expect(saves).toHaveLength(1);
    expect(saves[0]).toContain('Saves, SavesSlot, SavesLandscape, SavesDesktop');
    expect(saves[0]).toContain('| missing | #2618 |');
  });

  it('records the released Resources header across the gap and signoff tables', () => {
    const resourcesGap = gaps.split('\n').find((row) => row.startsWith('| ResourcesDesktop,'));
    const resourcesSignoff = signoff.split('\n').find((row) => row.startsWith('| Resources,'));

    for (const row of [resourcesGap, resourcesSignoff]) {
      expect(row).toContain('header A');
      expect(row).toContain('menu orb');
      expect(row).not.toMatch(/header A or B/i);
    }
  });
});

/** @param {string} artboard */
function readPreview(artboard) {
  const source = read(`project/${artboard}.dc.html`);
  const script = source.match(/<script\b[^>]*\bdata-dc-script\b[^>]*>([\s\S]*?)<\/script>/)?.[1];
  expect(script).toBeDefined();
  return { source, script };
}

describe('canvas preview navigation', () => {
  it('links only Slot 1 to the sample save history', () => {
    const { source, script } = readPreview('Saves');
    /** @type {{ slots: { hasHistory: boolean; openLabel: string }[] }} */
    const values = runInNewContext(`${script}\nnew Component().renderVals()`, {
      DCLogic: class {
        props = {};
      },
    });

    expect(source).toMatch(
      /<sc-if value="\{\{v\.hasHistory\}\}"[^>]*><a[^>]*href="SavesSlot\.dc\.html"[^>]*><\/a><\/sc-if>/,
    );
    expect(values.slots.filter((slot) => slot.hasHistory).map((slot) => slot.openLabel)).toEqual(['Open Slot 1']);
  });

  it('links only the represented message to the sample mail preview', () => {
    const { source, script } = readPreview('AdminImport');
    /** @type {{ mail: { subject: string; href?: string }[] }} */
    const values = runInNewContext(`${script}\nnew Component().renderVals()`, {
      DCLogic: class {
        props = { view: 'mail' };
      },
    });

    expect(source).toMatch(/<sc-for list="\{\{mail\}\}"[^>]*><a[^>]*href="\{\{m\.href\}\}"/);
    expect(values.mail.filter((message) => message.href).map(({ subject, href }) => [subject, href])).toEqual([
      ['Kevin invited you to play Dusk Helm', 'AdminMailOpen.dc.html'],
    ]);
  });

  it('links only Kim to the member detail preview', () => {
    const admin = read('project/Admin.dc.html');
    const links = [...admin.matchAll(/<a\b[^>]*href="UserType\.dc\.html"[^>]*>(.*?)<\/a>/gs)];

    expect(links).toHaveLength(1);
    expect(links[0]?.[1]).toContain('>Kim</div>');
  });

  it('keeps the Rat King import preview from opening a different game', () => {
    const adminImport = read('project/AdminImport.dc.html');

    expect(adminImport).toMatch(/<button\b[^>]* disabled[^>]*>Open game<\/button>/);
    expect(adminImport).not.toMatch(/<a\b[^>]*>Open game<\/a>/);
  });
});
