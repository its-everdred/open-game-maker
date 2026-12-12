import { execFileSync } from 'node:child_process';
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const temporary = await mkdtemp(join(tmpdir(), 'latchlight-export-'));
try {
  const out = join(temporary, 'mini');
  execFileSync('gm', ['export', '--profile', 'mini', '--out', out], { stdio: 'inherit' });
  let bytes = 0;
  for (const file of await readdir(out, { recursive: true, withFileTypes: true })) {
    if (file.isFile()) bytes += (await stat(join(file.parentPath, file.name))).size;
  }
  if (bytes >= 2_000_000) throw new Error(`Mini export uses ${bytes} bytes (limit 2,000,000)`);
  console.log(`Mini export uses ${bytes} bytes`);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
