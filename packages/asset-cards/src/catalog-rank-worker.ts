import { createHash } from 'node:crypto';
import { parentPort } from 'node:worker_threads';
import { prepareSearchRank, type PreparedSearchRank } from './search.js';
import type { ResolvedCard } from './types.js';

const cache = new Map<string, { hash: string; rank: PreparedSearchRank }>();
let rigs = new Set<string>();
let rigKey = '';
const seen = new Set<string>();
parentPort!.on(
  'message',
  (message: { type: 'start'; rigs: string[] } | { type: 'batch'; cards: ResolvedCard[] } | { type: 'end' }) => {
    if (message.type === 'start') {
      const next = JSON.stringify(message.rigs.sort());
      if (next !== rigKey) cache.clear();
      rigKey = next;
      rigs = new Set(message.rigs);
      seen.clear();
      parentPort!.postMessage(null);
    } else if (message.type === 'batch') {
      const ranks = message.cards.map((card) => {
        const hash = createHash('sha256').update(JSON.stringify(card)).digest('base64');
        let entry = cache.get(card.id);
        if (!entry || entry.hash !== hash) {
          entry = { hash, rank: prepareSearchRank(card, rigs) };
          cache.set(card.id, entry);
        }
        seen.add(card.id);
        return entry.rank;
      });
      parentPort!.postMessage(ranks);
    } else {
      for (const id of cache.keys()) if (!seen.has(id)) cache.delete(id);
      parentPort!.postMessage(null);
    }
  },
);
