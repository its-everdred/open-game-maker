import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { CatalogIndex } from '../src/catalog.js';
import { registerRenderedPhones } from '../src/catalog-rendered-phone.js';

describe('rendered portrait previews', () => {
  it('exposes the phone clip only for a matching source option with effective rights', async () => {
    const root = mkdtempSync(join(tmpdir(), 'ogm-rendered-phone-'));
    try {
      mkdirSync(join(root, 'sets/realistic-3d-fantasy'), { recursive: true });
      mkdirSync(join(root, 'review/pack-renders/dungeon'), { recursive: true });
      writeFileSync(join(root, 'review/pack-renders/dungeon/phone.mp4'), 'video');
      const option = join(root, 'review/pack-renders/dungeon/visual-option.json');
      writeFileSync(option, JSON.stringify({ pack: 'test-pack', hero_video_phone: 'phone.mp4' }));
      writeFileSync(
        join(root, 'sets/realistic-3d-fantasy/set.card.json'),
        JSON.stringify({
          packs: [
            {
              id: 'test-pack',
              visual_option: 'review/pack-renders/dungeon/visual-option.json',
              preview: { phone: 'review/pack-renders/dungeon/phone.mp4' },
            },
          ],
        }),
      );
      const asset = { id: 't1:test-pack@1', cardType: 'collection', pack: { id: 'test-pack' }, previews: {} };
      const recovered = { rights: { uses: ['in-game'] }, previews: {} };
      const catalog = { assets: [asset], recovered: new Map([[asset.id, recovered]]) } as unknown as CatalogIndex;
      await registerRenderedPhones(root, catalog);
      expect(asset.previews).toEqual({ phone: '/api/catalog/assets/t1%3Atest-pack%401/media/phone' });
      expect(recovered.previews).toEqual({ phone: 'review/pack-renders/dungeon/phone.mp4' });
      asset.previews = {};
      recovered.previews = {};
      writeFileSync(option, JSON.stringify({ pack: 'other-pack', hero_video_phone: 'phone.mp4' }));
      await registerRenderedPhones(root, catalog);
      expect(asset.previews).toEqual({});
      writeFileSync(option, JSON.stringify({ pack: 'test-pack', hero_video_phone: 'phone.mp4' }));
      recovered.rights.uses = [];
      await registerRenderedPhones(root, catalog);
      expect(asset.previews).toEqual({});
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
