import { Worker } from 'node:worker_threads';
import type { ResolvedCard } from '@ogm/asset-cards';

// Keep scanning and index recovery off the API event loop.
const scanner = String.raw`
async function scanCollections(root, assetCardsUrl) {
  const { createReadStream } = await import('node:fs');
  const { open } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const { CARD_INDEX_VERSION, INDEX_PATH, loadIndex } = await import(assetCardsUrl);
  const path = join(root, INDEX_PATH);
  try {
    const file = await open(path, 'r');
    try {
      const header = Buffer.alloc(256);
      const { bytesRead } = await file.read(header, 0, header.length, 0);
      const match = /^\s*\{\s*"version"\s*:\s*(\d+)\s*,/.exec(header.toString('utf8', 0, bytesRead));
      if (!match || Number(match[1]) !== CARD_INDEX_VERSION) return (await loadIndex(root)).collections;
    } finally {
      await file.close();
    }
  } catch (error) {
    if ((error).code === 'ENOENT') return (await loadIndex(root)).collections;
    throw error;
  }
  const stream = createReadStream(path, { encoding: 'utf8' });
  let depth = 0;
  let quoted = false;
  let escaped = false;
  let key = '';
  let readingKey = false;
  let expectingKey = false;
  let expectingValue = false;
  let target = false;
  let capture = '';
  try {
    for await (const chunk of stream) {
      for (const ch of chunk) {
        if (target) capture += ch;
        if (quoted) {
          if (readingKey) key += ch;
          if (escaped) escaped = false;
          else if (ch === '\\') escaped = true;
          else if (ch === '"') {
            quoted = false;
            if (readingKey) {
              readingKey = false;
              expectingValue = JSON.parse('"' + key.slice(0, -1) + '"') === 'collections';
            }
          }
          continue;
        }
        if (expectingValue && depth === 1 && ch !== ':' && !/\s/.test(ch) && ch !== '{') {
          throw new Error('Invalid collections');
        }
        if (ch === '"') {
          quoted = true;
          if (depth === 1 && expectingKey) {
            readingKey = true;
            expectingKey = false;
            key = '';
          }
          continue;
        }
        if (expectingValue && depth === 1 && ch === '{') {
          target = true;
          capture = '{';
          expectingValue = false;
        }
        if (ch === '{' || ch === '[') {
          depth++;
          if (depth === 1) expectingKey = true;
        } else if (ch === '}' || ch === ']') {
          depth--;
          if (target && depth === 1) {
            const collections = JSON.parse(capture);
            if (!collections || typeof collections !== 'object' || Array.isArray(collections))
              throw new Error('Invalid collections');
            return collections;
          }
        } else if (depth === 1 && ch === ',') {
          expectingKey = true;
          expectingValue = false;
        }
      }
    }
    throw new Error('Card index has no collections');
  } catch (error) {
    if (
      (error).code === 'ENOENT' ||
      error instanceof SyntaxError ||
      (error instanceof Error && ['Invalid collections', 'Card index has no collections'].includes(error.message))
    )
      return (await loadIndex(root)).collections;
    throw error;
  } finally {
    stream.destroy();
  }
}

`;

/** Read only the collections on a worker, including any stale-index rebuild. */
export function readStyleCollections(root: string, packs: string[]): Promise<Record<string, ResolvedCard>> {
  return scanOnWorker(root, { packs });
}

/**
 * Thumbnail hashes of public, non-private collections, read from the collections section alone (#2327): the blob
 * routes used to parse the whole card index for this, and every thumb 504ed for minutes after an index rewrite.
 */
export function readPublicCatalogThumbs(root: string): Promise<string[]> {
  return scanOnWorker(root, { thumbs: true });
}

function scanOnWorker(root: string, select: { packs: string[] }): Promise<Record<string, ResolvedCard>>;
function scanOnWorker(root: string, select: { thumbs: true }): Promise<string[]>;
function scanOnWorker(
  root: string,
  select: { packs?: string[]; thumbs?: true },
): Promise<Record<string, ResolvedCard> | string[]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      `
      const { parentPort, workerData } = require('node:worker_threads');
      ${scanner}
      scanCollections(workerData.root, workerData.assetCardsUrl).then(
        async (collections) => {
          if (workerData.thumbs) {
            const thumbs = [];
            for (const card of Object.values(collections)) {
              const thumb = card?.previews?.blob?.thumb;
              if (thumb && card.visibility !== 'private' && card.resolved?.rights?.audience === 'public') thumbs.push(thumb);
            }
            parentPort.postMessage({ result: thumbs });
            return;
          }
          const { packOf } = await import(workerData.assetCardsUrl);
          const wanted = new Set(workerData.packs);
          const selected = Object.fromEntries(Object.entries(collections).filter(([, card]) => wanted.has(packOf(card.id))));
          parentPort.postMessage({ result: selected });
        },
        (error) => { throw error; },
      );
    `,
      {
        eval: true,
        execArgv: process.execArgv.filter((arg) => !arg.startsWith('--input-type')),
        workerData: { root, ...select, assetCardsUrl: import.meta.resolve('@ogm/asset-cards') },
      },
    );
    let finished = false;
    worker.once('message', (message: { result: Record<string, ResolvedCard> | string[] }) => {
      finished = true;
      resolve(message.result);
    });
    worker.once('error', reject);
    worker.once('exit', (code) => {
      if (!finished) reject(new Error(`Style collections worker exited before completing (code ${code})`));
    });
  });
}
