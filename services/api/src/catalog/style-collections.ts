import { createReadStream } from 'node:fs';
import { open } from 'node:fs/promises';
import { join } from 'node:path';
import { CARD_INDEX_VERSION, INDEX_PATH, loadIndex, type ResolvedCard } from '@ogm/asset-cards';

/** Read only the top-level collections object, without parsing or copying the cards array. */
export async function readStyleCollections(root: string): Promise<Record<string, ResolvedCard>> {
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
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return (await loadIndex(root)).collections;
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
      for (const ch of chunk as string) {
        if (target) capture += ch;
        if (quoted) {
          if (readingKey) key += ch;
          if (escaped) escaped = false;
          else if (ch === '\\') escaped = true;
          else if (ch === '"') {
            quoted = false;
            if (readingKey) {
              readingKey = false;
              expectingValue = JSON.parse(`"${key.slice(0, -1)}"`) === 'collections';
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
            const collections: unknown = JSON.parse(capture);
            if (!collections || typeof collections !== 'object' || Array.isArray(collections))
              throw new Error('Invalid collections');
            return collections as Record<string, ResolvedCard>;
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
      (error as NodeJS.ErrnoException).code === 'ENOENT' ||
      error instanceof SyntaxError ||
      (error instanceof Error && ['Invalid collections', 'Card index has no collections'].includes(error.message))
    )
      return (await loadIndex(root)).collections;
    throw error;
  } finally {
    stream.destroy();
  }
}
