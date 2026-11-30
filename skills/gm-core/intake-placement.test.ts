import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const CORE = readFileSync(fileURLToPath(new URL('./SKILL.md', import.meta.url)), 'utf8');
const TEMPLATE = readFileSync(
  fileURLToPath(new URL('../../packages/game-repo-template/templates/skills/gm-core/SKILL.md', import.meta.url)),
  'utf8',
);

describe('intake placement guidance', () => {
  it('keeps the installed skill and generated game skill on Aiur Run/intake without OGM scheduling', () => {
    for (const skill of [CORE, TEMPLATE]) {
      expect(skill).toContain("Aiur's Run/intake workflow");
      expect(skill).toContain('OGM does not schedule work itself');
      expect(skill).toContain('effort share');
      expect(skill).toContain('compact current-priorities view');
      expect(skill).toContain('Never ask Kevin for per-machine percentages');
      expect(skill).toContain('NUC asset library');
      expect(skill).toContain('visual options');
      expect(skill).toContain('substantial rework');
    }
  });
});
