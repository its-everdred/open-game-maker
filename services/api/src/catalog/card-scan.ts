import { Worker } from 'node:worker_threads';

type ScanOptions = {
  root: string;
  indexPath: string;
  files: string[];
  includeIndex: boolean;
  state: boolean;
  fingerprint: boolean;
  catalog?: boolean;
};

type ScanResult = { state?: string; fingerprint?: string; catalog?: string; newestChange?: number; stamp: string };
type ScanMessage = ScanResult | { error: { name: string; message: string; code?: string } };

// The library can contain tens of thousands of cards. Keep synchronous metadata reads off the API event loop,
// and avoid scheduling a separate libuv promise for every file on each snapshot.
const scanner = String.raw`
const { parentPort, workerData } = require('node:worker_threads');
const { createHash } = require('node:crypto');
const { lstatSync, readdirSync, statSync } = require('node:fs');
const { join, relative } = require('node:path');

try {
  const { root, indexPath, files, includeIndex, state, fingerprint, catalog } = workerData;
  const stateHash = state ? createHash('sha256') : undefined;
  const fingerprintHash = fingerprint ? createHash('sha256') : undefined;
  const catalogHash = catalog ? createHash('sha256') : undefined;
  let stamp = '';
  let newestChange = 0;
  const missing = (error) => error && (error.code === 'ENOENT' || error.code === 'ENOTDIR');
  const directory = (path, recurse) => {
    let info;
    try { info = lstatSync(path); } catch (error) { if (!missing(error)) throw error; }
    stateHash.update([relative(root, path), info?.ino ?? 'missing', info?.ctimeMs ?? 0].join('\0') + '\n');
    if (!recurse || !info?.isDirectory() || info.isSymbolicLink()) return;
    const entries = readdirSync(path, { withFileTypes: true });
    for (const entry of entries.filter((item) => item.isDirectory()).sort((a, b) => a.name.localeCompare(b.name)))
      directory(join(path, entry.name), true);
  };
  if (stateHash) {
    directory(root, false);
    for (const top of ['packs', 'inspiration', 'sets']) {
      const path = join(root, top);
      directory(path, false);
      let ids;
      try { ids = readdirSync(path); } catch (error) { if (!missing(error)) throw error; ids = []; }
      for (const id of ids.sort()) {
        directory(join(path, id), false);
        directory(join(path, id, 'cards'), true);
      }
    }
  }
  for (const file of files) {
    let info;
    try { info = statSync(file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (file === indexPath)
      stamp = [info?.ino ?? 'missing', info?.mtimeMs ?? 0, info?.ctimeMs ?? 0, info?.size ?? 0].join(':');
    if (stateHash && (includeIndex || file !== indexPath))
      stateHash.update([relative(root, file), info?.ino ?? 'missing', info?.ctimeMs ?? 0, info?.size ?? 0].join('\0') + '\n');
    if (fingerprintHash)
      fingerprintHash.update([relative(root, file), info?.ino ?? 'missing', info?.mtimeMs ?? 0, info?.ctimeMs ?? 0, info?.size ?? 0].join('\0') + '\n');
    if (catalogHash && file !== indexPath) {
      newestChange = Math.max(newestChange, info?.ctimeMs ?? Date.now());
      catalogHash.update([relative(root, file), info?.ino ?? 'missing', info?.mtimeMs ?? 0, info?.ctimeMs ?? 0, info?.size ?? 0].join('\0') + '\n');
    }
  }
  parentPort.postMessage({ state: stateHash?.digest('hex'), fingerprint: fingerprintHash?.digest('hex'), catalog: catalogHash?.digest('hex'), newestChange, stamp });
} catch (error) {
  parentPort.postMessage({ error: { name: error.name, message: error.message, code: error.code } });
}
`;

export function scanCardMetadata(options: ScanOptions): Promise<ScanResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(scanner, { eval: true, workerData: { kind: 'catalog-metadata', ...options } });
    let finished = false;
    worker.once('message', (message: ScanMessage) => {
      finished = true;
      if ('error' in message) {
        const error = Object.assign(new Error(message.error.message), {
          name: message.error.name,
          code: message.error.code,
        });
        reject(error);
      } else resolve(message);
    });
    worker.once('error', reject);
    worker.once('exit', (code) => {
      if (!finished) reject(new Error(`Catalog metadata worker exited before completing (code ${code})`));
    });
  });
}
