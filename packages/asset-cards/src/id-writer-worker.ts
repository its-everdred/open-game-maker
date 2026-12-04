import { randomUUID } from 'node:crypto';
import { rename, unlink } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { isMainThread, parentPort, workerData } from 'node:worker_threads';

import { cardFiles } from './build.js';
import { directoryStamps, idIndexFresh } from './id-fresh.js';
import type { CardIndex } from './types.js';

type Payload = {
  root: string;
  shell: Omit<CardIndex, 'cards'>;
  offsets: Array<{ id: string; offset: number; length: number }>;
  json: { dev: number; ino: number; size: number; mtimeMs: number; ctimeMs: number };
};

export async function writeIdIndexNow({ root, shell, offsets, json }: Payload): Promise<void> {
  const path = join(root, 'index', 'cards.ids.sqlite');
  const tmp = `${path}.${process.pid}.${randomUUID()}.tmp`;
  const db = new DatabaseSync(tmp);
  try {
    db.exec(
      'CREATE TABLE meta (value TEXT NOT NULL); CREATE TABLE cards (id TEXT PRIMARY KEY, offset INTEGER NOT NULL, length INTEGER NOT NULL) WITHOUT ROWID; BEGIN',
    );
    const put = db.prepare('INSERT OR REPLACE INTO cards VALUES (?, ?, ?)');
    for (const item of offsets) put.run(item.id, item.offset, item.length);
    const dirs = directoryStamps(root, json.mtimeMs);
    const paths = (await cardFiles(root)).map((file) => relative(root, file));
    if (!shell.inputs || paths.length !== shell.inputs.length || paths.some((item, at) => item !== shell.inputs![at]))
      throw new Error('card list changed while building index');
    if (!(await idIndexFresh(root, shell.inputs, dirs, json.mtimeMs)))
      throw new Error('card inputs changed while building index');
    db.prepare('INSERT INTO meta VALUES (?)').run(
      JSON.stringify({
        shell,
        dirs,
        dev: json.dev,
        ino: json.ino,
        size: json.size,
        mtimeMs: json.mtimeMs,
        ctimeMs: json.ctimeMs,
      }),
    );
    db.exec('COMMIT');
    db.close();
    await rename(tmp, path);
  } catch (error) {
    if (db.isOpen) db.close();
    await unlink(tmp).catch(() => undefined);
    throw error;
  }
}

if (!isMainThread) {
  const init = workerData as Omit<Payload, 'offsets'> & { hasInputs: boolean };
  const payload: Payload = { root: init.root, shell: init.shell, offsets: [], json: init.json };
  if (init.hasInputs) payload.shell.inputs = [];
  parentPort!.on('message', (message: { inputs?: string[]; offsets?: Payload['offsets']; done?: boolean }) => {
    if (message.inputs) payload.shell.inputs!.push(...message.inputs);
    if (message.offsets) payload.offsets.push(...message.offsets);
    if (message.done) {
      void writeIdIndexNow(payload)
        .then(
          () => parentPort!.postMessage({ ok: true }),
          (error: unknown) =>
            parentPort!.postMessage({ error: error instanceof Error ? error.message : String(error) }),
        )
        .finally(() => parentPort!.close());
    }
  });
}
