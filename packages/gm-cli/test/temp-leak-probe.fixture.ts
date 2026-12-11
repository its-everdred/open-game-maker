import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { it } from 'vitest';

it('deliberately leaves each guarded temporary directory prefix behind', () => {
  for (const prefix of ['publish-', 'gm-cli-', 'gm-lib-', 'ogm-api-blobs-', 'ogm-api-games-', 'ogm-api-private-']) {
    mkdtempSync(join(tmpdir(), prefix));
  }
});
