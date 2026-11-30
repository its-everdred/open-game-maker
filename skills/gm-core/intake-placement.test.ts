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
      const guidance = skill.toLowerCase();
      expect(guidance).toContain("aiur's run/intake workflow");
      expect(guidance).toContain('ogm does not schedule work itself');
      expect(guidance).toContain('effort share');
      expect(guidance).toContain('compact current-priorities view');
      expect(guidance).toContain('never ask kevin for per-machine percentages');
      expect(guidance).toContain('nuc asset library');
      expect(guidance).toContain('visual options');
      expect(guidance).toContain('substantial rework');
    }
  });
});
