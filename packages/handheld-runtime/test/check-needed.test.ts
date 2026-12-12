import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

test('rejects an ARM executable header without a loadable code segment', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ogm-check-needed-'));
  try {
    const binary = join(directory, 'ogmrt');
    const header = Buffer.alloc(52);
    header.set([0x7f, 0x45, 0x4c, 0x46, 1, 1, 1]); // ELF32, little endian, version 1
    header.writeUInt16LE(2, 16); // ET_EXEC
    header.writeUInt16LE(40, 18); // EM_ARM
    header.writeUInt32LE(1, 20); // ELF version
    header.writeUInt32LE(0x10000, 24); // Entry address
    header.writeUInt32LE(0x05000400, 36); // EABI5, hard-float ABI
    header.writeUInt16LE(header.length, 40);
    writeFileSync(binary, header, { mode: 0o755 });

    const check = fileURLToPath(new URL('../scripts/check-needed.sh', import.meta.url));
    const result = spawnSync('sh', [check, binary], { encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('no executable LOAD segment');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
