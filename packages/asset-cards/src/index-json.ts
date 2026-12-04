import { open } from 'node:fs/promises';
import { Worker } from 'node:worker_threads';
import type { CardIndex } from './types.js';

/** Write the same JSON shape in bounded batches; the caller owns atomic replacement. */
export async function writeIndexJson(
  path: string,
  index: CardIndex,
): Promise<Array<{ id: string; offset: number; length: number }>> {
  const file = await open(path, 'wx');
  const offsets: Array<{ id: string; offset: number; length: number }> = [];
  try {
    const { cards, ...rest } = index;
    const head = JSON.stringify(rest);
    const prefix = `${head.slice(0, -1)},"cards":[`;
    await file.writeFile(prefix);
    const prefixLength = Buffer.byteLength(prefix);
    let position = prefixLength;
    for (let at = 0; at < cards.length; at += 128) {
      const batch: string[] = [];
      for (const card of cards.slice(at, at + 128)) {
        const comma = position > prefixLength ? ',' : '';
        const text = JSON.stringify(card);
        position += Buffer.byteLength(comma);
        const length = Buffer.byteLength(text);
        offsets.push({ id: card.id, offset: position, length });
        position += length;
        batch.push(comma, text);
      }
      await file.writeFile(batch.join(''));
    }
    await file.writeFile(']}\n');
  } finally {
    await file.close();
  }
  return offsets;
}

// Parse the potentially large saved index away from the API event loop. Transfer
// cards in bounded batches so deserializing one message cannot block it either.
const parser = `
const { parentPort, workerData } = require('node:worker_threads');
const { readFileSync } = require('node:fs');
try {
  const data = JSON.parse(readFileSync(workerData, 'utf8'));
  if (!data || typeof data !== 'object' || !Array.isArray(data.cards)) {
    parentPort.postMessage({ invalid: true });
    parentPort.close();
  } else {
    const { cards, ...rest } = data;
    let at = 0;
    parentPort.postMessage({ rest });
    parentPort.on('message', () => {
      if (at >= cards.length) {
        parentPort.postMessage({ done: true });
        parentPort.close();
      } else {
        parentPort.postMessage({ chunk: cards.slice(at, at + 128) });
        at += 128;
      }
    });
  }
} catch {
  parentPort.postMessage({ invalid: true });
  parentPort.close();
}`;

export function readIndexJson(path: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(parser, {
      eval: true,
      execArgv: process.execArgv.filter((arg) => !arg.startsWith('--input-type')),
      workerData: path,
    });
    let result: Record<string, unknown> | undefined;
    let finished = false;
    const cards: unknown[] = [];
    worker.on(
      'message',
      (message: { rest?: Record<string, unknown>; chunk?: unknown[]; done?: boolean; invalid?: boolean }) => {
        if (message.invalid) {
          finished = true;
          reject(new Error('Could not parse card index'));
        } else if (message.done) {
          finished = true;
          resolve({ ...result, cards });
        } else {
          if (message.rest) result = message.rest;
          if (message.chunk) cards.push(...message.chunk);
          worker.postMessage('next');
        }
      },
    );
    worker.once('error', reject);
    worker.once('exit', (code) => {
      if (!finished) reject(new Error(`Card index worker exited before completing (code ${code})`));
    });
  });
}
