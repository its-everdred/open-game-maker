import { open, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Worker } from 'node:worker_threads';

import { CARD_INDEX_VERSION, INDEX_PATH } from './index-constants.js';
import { isAtlasSpriteId } from './atlas-identity.js';
import { idIndexFresh, type Directories } from './id-fresh.js';
import type { CardIndex, ResolvedCard } from './types.js';

const SIDE = join('index', 'cards.ids.sqlite');
type Offset = { id: string; offset: number; length: number };

/** Publish offsets only after the corresponding JSON has been atomically installed. */
export async function writeIdIndex(
  root: string,
  index: CardIndex,
  offsets: Offset[],
  json: { dev: number; ino: number; size: number; mtimeMs: number; ctimeMs: number },
): Promise<void> {
  const shell = Object.fromEntries(Object.entries(index).filter(([key]) => key !== 'cards'));
  if (offsets.length < 1000) {
    const { writeIdIndexNow } = await import('./id-writer-worker.js');
    await writeIdIndexNow({ root, shell: shell as Omit<CardIndex, 'cards'>, offsets, json });
    return;
  }
  const { inputs, ...header } = shell as Omit<CardIndex, 'cards'>;
  await new Promise<void>((resolve, reject) => {
    const worker = new Worker(new URL('../dist/id-writer-worker.js', import.meta.url), {
      workerData: { root, shell: header, hasInputs: inputs !== undefined, json },
      execArgv: process.execArgv.filter((arg) => !arg.startsWith('--input-type')),
    });
    let finished = false;
    worker.once('message', (message: { ok?: boolean; error?: string }) => {
      finished = true;
      if (message.ok) resolve();
      else reject(new Error(message.error ?? 'asset ID index writer failed'));
    });
    worker.once('error', (error) => {
      finished = true;
      reject(error);
    });
    worker.once('exit', (code) => {
      if (!finished) {
        finished = true;
        reject(new Error(`asset ID index writer exited early (${code})`));
      }
    });
    // Bound each structured clone and yield between messages, keeping large rebuilds responsive.
    void (async () => {
      for (let at = 0; at < (inputs?.length ?? 0) && !finished; at += 1024) {
        worker.postMessage({ inputs: inputs!.slice(at, at + 1024) });
        await new Promise<void>((next) => setImmediate(next));
      }
      for (let at = 0; at < offsets.length && !finished; at += 1024) {
        worker.postMessage({ offsets: offsets.slice(at, at + 1024) });
        await new Promise<void>((next) => setImmediate(next));
      }
      if (!finished) worker.postMessage({ done: true });
    })().catch((error: unknown) => {
      finished = true;
      void worker.terminate();
      reject(error);
    });
  });
}

/** Return a small index containing requested cards, with full-index fallback on stale or missing sidecars. */
export async function loadIdIndex(root: string, ids: readonly string[]): Promise<CardIndex> {
  let db: DatabaseSync | undefined;
  try {
    const before = await stat(join(root, INDEX_PATH));
    db = new DatabaseSync(join(root, SIDE), { readOnly: true });
    const row = db.prepare('SELECT value FROM meta').get() as { value: string };
    const meta = JSON.parse(row.value) as {
      shell: Omit<CardIndex, 'cards'>;
      dev: number;
      ino: number;
      size: number;
      mtimeMs: number;
      ctimeMs: number;
      dirs: Directories;
    };
    if (
      before.dev !== meta.dev ||
      before.ino !== meta.ino ||
      before.size !== meta.size ||
      before.mtimeMs !== meta.mtimeMs ||
      before.ctimeMs !== meta.ctimeMs ||
      meta.shell.version !== CARD_INDEX_VERSION ||
      !meta.shell.collections ||
      !Array.isArray(meta.shell.soundSets) ||
      !Array.isArray(meta.shell.errors)
    )
      throw new Error('index replaced or invalid');
    if (!meta.shell.inputs || !(await idIndexFresh(root, meta.shell.inputs, meta.dirs, before.mtimeMs)))
      throw new Error('card inputs changed');
    const file = await open(join(root, INDEX_PATH), 'r');
    const cards: ResolvedCard[] = [];
    try {
      const lookup = db.prepare('SELECT offset, length FROM cards WHERE id = ?');
      for (const id of new Set(ids)) {
        const entry = lookup.get(id) as { offset: number; length: number } | undefined;
        if (!entry) continue;
        if (
          !Number.isSafeInteger(entry.offset) ||
          !Number.isSafeInteger(entry.length) ||
          entry.offset < 0 ||
          entry.length <= 0 ||
          entry.offset + entry.length > before.size
        )
          throw new Error('invalid card offset');
        const bytes = Buffer.alloc(entry.length);
        const { bytesRead } = await file.read(bytes, 0, entry.length, entry.offset);
        if (bytesRead !== entry.length) throw new Error('short card read');
        const card = JSON.parse(bytes.toString('utf8')) as ResolvedCard;
        if (card.id !== id) throw new Error('wrong card');
        cards.push(card);
      }
    } finally {
      await file.close();
    }
    const after = await stat(join(root, INDEX_PATH));
    if (
      after.dev !== before.dev ||
      after.ino !== before.ino ||
      after.size !== before.size ||
      after.mtimeMs !== before.mtimeMs ||
      after.ctimeMs !== before.ctimeMs
    )
      throw new Error('index replaced');
    const result = { ...meta.shell, cards };
    for (const id of ids) {
      if (isAtlasSpriteId(id) && !cards.some((card) => card.id === id)) {
        const { cardById } = await import('./atlas.js');
        const atlas = cardById(root, result, id);
        if (atlas) cards.push(atlas);
      }
    }
    return result;
  } catch {
    const { loadIndex } = await import('./build.js');
    return loadIndex(root);
  } finally {
    db?.close();
  }
}
