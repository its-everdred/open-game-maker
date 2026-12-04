import { preparedSearchRank, type PreparedSearchRank } from './search.js';
import type { CatalogAsset } from './catalog.js';

export type CatalogRank = ReturnType<typeof preparedSearchRank>;
const normalizedTitles = new WeakMap<CatalogAsset, string>();
const syntheticRanks = new Map<number, CatalogRank>();

export function compareCatalogRank(a: CatalogRank, b: CatalogRank): number {
  return b.tier - a.tier || b.score - a.score || a.collection - b.collection || b.status - a.status;
}

export function catalogRank(
  asset: CatalogAsset,
  prepared: PreparedSearchRank | undefined,
  words: string[],
  normalized: string[],
  tokens: (text: string) => string[],
): CatalogRank {
  const titleWords = asset.cardType === 'collection' && normalized.length > 1 ? tokens(asset.title) : [];
  const titleMatch = titleWords.length > 0 && normalized.every((word, index) => titleWords[index] === word);
  let title = normalizedTitles.get(asset);
  if (!prepared && words.length && title === undefined) {
    title = ` ${tokens(asset.title).join(' ')} `;
    normalizedTitles.set(asset, title);
  }
  if (!prepared) {
    const score = words.length ? 1 + normalized.filter((word) => title!.includes(` ${word} `)).length * 2 : 0;
    if (titleMatch) return { tier: 0.5, score, collection: 1, status: 2 };
    const existing = syntheticRanks.get(score);
    if (existing) return existing;
    const rank = { tier: 0, score, collection: 0, status: 2 };
    if (score <= 100) syntheticRanks.set(score, rank);
    return rank;
  }
  const rank = preparedSearchRank(prepared, words);
  if (titleMatch) rank.tier = 0.5;
  if (words.length && rank.score === 0) rank.score = 1;
  return rank;
}
