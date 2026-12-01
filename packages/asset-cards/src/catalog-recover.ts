import { lstat, readFile, realpath } from 'node:fs/promises';
import { isAbsolute, join, relative } from 'node:path';

import { effectiveRights, rightsAgree, validateCardRights } from '@ogm/contracts';
import { z } from 'zod';

import { catalogKind } from './catalog-kind.js';
import { catalogMediaRefs, type CatalogMediaRole } from './catalog-media.js';
import { addCatalogCounts, registerRecoveredSearch, type CatalogAsset, type CatalogIndex } from './catalog.js';
import { STYLE_FAMILY_IDS } from './families.js';
import { intersectRights } from './resolve.js';
import type { CardIndex, Rights } from './types.js';

const path = z
  .string()
  .min(1)
  .refine((value) => !value.startsWith('/') && !value.includes('\\') && !value.split('/').includes('..'));
const preview = z
  .object({
    thumb: path.optional(),
    sheet: path.optional(),
    waveform: path.optional(),
    clip: path.optional(),
    specimen: path.optional(),
    diorama: path.optional(),
    loop: path.optional(),
  })
  .optional();
const status = z.enum(['draft', 'measured', 'tagged', 'reviewed', 'quarantined', 'rejected']);
const describe = z.object({ style_family: z.enum([...STYLE_FAMILY_IDS, 'photoreal', 'any']).optional() }).optional();
const font = z.object({
  family: z.string(),
  style: z.string(),
  weight: z.number().optional(),
  weight_range: z.tuple([z.number(), z.number()]).optional(),
  italic: z.boolean().optional(),
  categories: z
    .array(z.enum(['pixel', 'handwritten', 'serif', 'sans', 'display', 'monospace', 'blackletter', 'condensed']))
    .optional(),
  glyph_ranges: z.array(
    z.enum(['basic-latin', 'latin-1', 'latin-ext-a', 'latin-ext-b', 'greek', 'cyrillic', 'symbols', 'cjk']),
  ),
  glyph_count: z.number().optional(),
  monospace: z.boolean().optional(),
  pixel_font_px: z.number().nullable().optional(),
  formats: z.array(z.enum(['ttf', 'otf', 'woff', 'woff2', 'bmfont'])),
});
const cardSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  card_type: z.literal('asset'),
  status,
  kind: z.string(),
  subkind: z.string().optional(),
  collection: z.string(),
  describe,
  rights: z.unknown().optional(),
  license: z.string().optional(),
  previews: preview,
  source: z.object({ files: z.array(z.object({ path, role: z.string() })) }).optional(),
  generation: z.object({ method: z.literal('ai') }).optional(),
  font: font.optional(),
  anim: z
    .object({
      clips: z.array(
        z.object({ name: z.string(), duration_s: z.number().nonnegative(), loop: z.boolean().optional() }),
      ),
    })
    .optional(),
});
const collectionSchema = z.object({
  id: z.string(),
  card_type: z.literal('collection'),
  status,
  describe,
  rights: z.unknown(),
  license: z.string().optional(),
  generation: z.object({ method: z.literal('ai') }).optional(),
  collection_info: z.object({ counts: z.record(z.string(), z.number().int().nonnegative()).optional() }).optional(),
});

export type RecoveredMedia = {
  rights: Omit<Rights, 'uses'> & { uses: string[] };
  previews: Partial<Record<Exclude<CatalogMediaRole, 'source'>, string>>;
  sourcePath?: string;
};

async function readInside(root: string, file: string): Promise<string> {
  const base = await realpath(root);
  const candidate = join(base, file);
  const [info, resolved] = await Promise.all([lstat(candidate), realpath(candidate)]);
  const within = relative(base, resolved);
  if (!info.isFile() || info.isSymbolicLink() || within.startsWith('..') || isAbsolute(within)) {
    throw new Error('card path leaves library');
  }
  return readFile(resolved, 'utf8');
}

function rightsOf(value: unknown): Rights | undefined {
  const validated = validateCardRights(value);
  if (!validated.ok) return;
  try {
    const rights = effectiveRights(validated.rights.basis);
    if (!rightsAgree(validated.rights, rights)) return;
    return { uses: [...rights.uses].sort(), audience: rights.audience, redistribution: rights.redistribution };
  } catch {
    return;
  }
}

/** Recover usable fields only when unsupported metadata made a card fail full validation. Rights still use the strict schema. */
export async function recoverCatalogCards(root: string, cards: CardIndex, catalogue: CatalogIndex): Promise<void> {
  const packs = new Map(catalogue.packs.map((pack) => [pack.id, pack]));
  const known = new Set(catalogue.assets.map((asset) => asset.id));
  for (const error of cards.errors) {
    const collectionMatch = /^packs\/([a-z0-9][a-z0-9-]*)\/collection\.card\.json$/.exec(error.path);
    if (collectionMatch) {
      const pack = packs.get(collectionMatch[1]!);
      if (pack) {
        try {
          const parsed = collectionSchema.safeParse(JSON.parse(await readInside(root, error.path)));
          if (
            parsed.success &&
            parsed.data.id.startsWith(`t1:${pack.id}@`) &&
            !['quarantined', 'rejected'].includes(parsed.data.status) &&
            rightsOf(parsed.data.rights)
          ) {
            const effective = rightsOf(parsed.data.rights)!;
            const declared = validateCardRights(parsed.data.rights);
            if (!declared.ok) continue;
            pack.rights = { ...effective, attribution: declared.rights.attribution ?? null };
            const version = /@([^@/]+)$/.exec(parsed.data.id)?.[1];
            if (version && parsed.data.describe?.style_family)
              catalogue.collectionStyles.set(`${pack.id}\0${version}`, parsed.data.describe.style_family);
            pack.license = parsed.data.license ?? pack.license;
            pack.aiGenerated = parsed.data.generation?.method === 'ai';
            addCatalogCounts(pack, parsed.data.collection_info?.counts ?? {});
          }
        } catch {
          /* A malformed collection contributes no unverified counts. */
        }
      }
      continue;
    }
    const match = /^packs\/([a-z0-9][a-z0-9-]*)\/cards\/(.+\.card\.json)$/.exec(error.path);
    if (!match || match[2]!.split('/').includes('..')) continue;
    const pack = packs.get(match[1]!);
    if (!pack) continue;
    try {
      const [input, parentInput] = await Promise.all([
        readInside(root, error.path),
        readInside(root, join('packs', pack.id, 'collection.card.json')),
      ]);
      const parsed = cardSchema.safeParse(JSON.parse(input));
      const parent = collectionSchema.safeParse(JSON.parse(parentInput));
      if (!parsed.success || !parent.success) continue;
      const card = parsed.data;
      if (
        !card.id.startsWith(`t1:${pack.id}/`) ||
        card.collection !== parent.data.id ||
        !parent.data.id.startsWith(`t1:${pack.id}@`) ||
        known.has(card.id)
      )
        continue;
      if (['quarantined', 'rejected'].includes(card.status) || ['quarantined', 'rejected'].includes(parent.data.status))
        continue;
      const parentRights = rightsOf(parent.data.rights);
      const own = card.rights === undefined ? undefined : rightsOf(card.rights);
      if (!parentRights || (card.rights !== undefined && !own)) continue;
      const effective = own ? intersectRights(parentRights, own) : parentRights;
      const declared = validateCardRights(card.rights ?? parent.data.rights);
      if (!declared.ok) continue;
      const rights = { ...effective, attribution: declared.rights.attribution ?? null };
      const kind = catalogKind(card.kind, card.subkind);
      const version = /@([^@/]+)$/.exec(card.id)?.[1];
      if (!kind || !version || version === '.' || version === '..') continue;
      const primary = card.source?.files.find((file) => file.role === 'primary');
      const sourcePath = primary ? join('packs', pack.id, version, 'extracted', primary.path) : undefined;
      const previews = card.previews ?? {};
      const asset: CatalogAsset = {
        id: card.id,
        title: card.title,
        kind,
        pack: { id: pack.id, vendor: pack.vendor, title: pack.title, storeUrl: pack.storeUrl },
        license: card.license ?? parent.data.license ?? 'NOASSERTION',
        rights,
        aiGenerated: (card.generation ?? parent.data.generation)?.method === 'ai',
        style: card.describe?.style_family ?? parent.data.describe?.style_family ?? null,
        tags: [],
        previews: catalogMediaRefs(card.id, previews, !!sourcePath && rights.uses.includes('in-game')),
        usedIn: [],
        ...(card.font ? { font: card.font } : {}),
        clips: card.anim?.clips ?? [],
      };
      registerRecoveredSearch(
        asset,
        card.kind,
        card.status,
        [
          card.kind,
          card.subkind,
          card.font?.family,
          card.font?.style,
          ...(card.font?.categories ?? []),
          ...(card.source?.files ?? []).map((file) => file.path),
          ...(card.anim?.clips ?? []).map((clip) => clip.name),
        ].join(' '),
      );
      catalogue.assets.push(asset);
      catalogue.recovered.set(card.id, { rights, previews, sourcePath });
      known.add(card.id);
    } catch {
      /* Invalid or missing inputs are omitted rather than widening rights. */
    }
  }
}
