import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const runner = resolve(import.meta.dirname, '../scripts/heap-profile.mjs');
const preload = resolve(import.meta.dirname, '../scripts/heap-profile-preload.mjs');

describe('offline heap replay safety', () => {
  it('rejects an output inside an input before creating it', () => {
    const root = mkdtempSync(join(tmpdir(), 'heap-replay-'));
    try {
      mkdirSync(join(root, 'assets'));
      writeFileSync(join(root, 'database'), 'fixture');
      writeFileSync(join(root, 'archive'), 'fixture');
      expect(() =>
        execFileSync(
          process.execPath,
          [
            runner,
            `--database=${root}/database`,
            `--assets=${root}/assets`,
            `--archive=${root}/archive`,
            '--game=fixture',
            `--output=${root}/assets/output`,
          ],
          { stdio: 'pipe' },
        ),
      ).toThrow(/Output and inputs must not overlap/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('does not start the profiler inside worker threads', () => {
    const root = mkdtempSync(join(tmpdir(), 'heap-replay-worker-'));
    try {
      writeFileSync(join(root, 'replay-config.json'), JSON.stringify({ output: root, sockets: {} }));
      const source = `const { Worker } = require('node:worker_threads'); const fs = require('node:fs'); const w = new Worker("import(" + JSON.stringify(${JSON.stringify(preload)}) + ").catch(() => process.exit(1))", { eval: true }); w.on('exit', (code) => process.exit(code || fs.existsSync('snapshot.sock') ? 1 : 0));`;
      expect(() =>
        execFileSync(process.execPath, ['-e', source], { cwd: root, stdio: 'pipe', timeout: 10000 }),
      ).not.toThrow();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 15000);

  it('blocks connections to services outside the replay ports', () => {
    const root = mkdtempSync(join(tmpdir(), 'heap-replay-network-'));
    try {
      writeFileSync(join(root, 'replay-config.json'), JSON.stringify({ sockets: { 45921: 'replay.sock' } }));
      const source = `const net = require('node:net'); try { net.connect({host:'127.0.0.1',port:443}); process.exit(1) } catch (e) { if (!e.message.includes('only permits')) process.exit(2) }`;
      expect(() =>
        execFileSync(process.execPath, ['--import', preload, '-e', source], { cwd: root, stdio: 'pipe' }),
      ).not.toThrow();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
