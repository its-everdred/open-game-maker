import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import { basename, extname, isAbsolute, join, relative } from 'node:path';

import { z } from 'zod';

import type { CatalogKind } from './catalog-kind.js';
import { catalogMediaRefs } from './catalog-media.js';
import type { CatalogIndex, CatalogPackInput } from './catalog.js';
import type { Rights } from './types.js';

const usageSchema = z.object({
  uses: z.array(z.string()),
  audience: z.enum(['private', 'public']),
  redistribution: z.enum(['none', 'in-build', 'free']),
  attribution: z.string().nullable().optional(),
});
const generationSchema = z.object({ method: z.string() });
const manifestSchema = z.object({
  generation: generationSchema.optional(),
  ai_generated: z.boolean().optional(),
  versions: z.record(
    z.string(),
    z.object({
      usage_rights: usageSchema.optional(),
      generation: generationSchema.optional(),
      ai_generated: z.boolean().optional(),
    }),
  ),
});

/** The catalogue's missing cards still have pack manifests and files. Index their supported files without copying them. */
export async function indexUncardedPacks(
  root: string,
  inputs: readonly CatalogPackInput[],
  catalogue: CatalogIndex,
): Promise<void> {
  const base = await realpath(root);
  const byId = new Map(catalogue.packs.map((pack) => [pack.id, pack]));
  const cardedPacks = new Set(catalogue.assets.map((asset) => asset.pack.id));
  const pending = inputs.filter(
    (pack) =>
      (pack.card === null || pack.asset_cards === 0) &&
      !cardedPacks.has(pack.id) &&
      /^[a-z0-9][a-z0-9-]*$/.test(pack.id) &&
      !!pack.version &&
      /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(pack.version),
  );
  catalogue.uncardedRoots = pending.map((pack) => join('packs', pack.id, pack.version!, 'extracted'));
  let next = 0;
  const worker = async () => {
    while (next < pending.length) {
      const input = pending[next++]!;
      const pack = byId.get(input.id);
      if (!pack || !input.version) continue;
      if (input.card && !pack.rights) continue;
      try {
        const packRoot = join(base, 'packs', input.id);
        const manifestPath = join(packRoot, 'pack.json');
        const extracted = join(packRoot, input.version, 'extracted');
        const [manifestFile, extractedPath, packPath, manifestInfo, directoryInfo, packInfo] = await Promise.all([
          realpath(manifestPath),
          realpath(extracted),
          realpath(packRoot),
          lstat(manifestPath),
          lstat(extracted),
          lstat(packRoot),
        ]);
        const inside = (candidate: string) => {
          const part = relative(base, candidate);
          return !isAbsolute(part) && part !== '..' && !part.startsWith('../');
        };
        if (
          !packInfo.isDirectory() ||
          packInfo.isSymbolicLink() ||
          packPath !== packRoot ||
          !manifestInfo.isFile() ||
          manifestInfo.isSymbolicLink() ||
          manifestFile !== manifestPath ||
          !directoryInfo.isDirectory() ||
          directoryInfo.isSymbolicLink() ||
          extractedPath !== extracted ||
          !inside(manifestFile) ||
          !inside(extractedPath)
        )
          continue;
        const parsed = manifestSchema.safeParse(JSON.parse(await readFile(manifestFile, 'utf8')));
        const declared = parsed.success ? parsed.data.versions[input.version]?.usage_rights : undefined;
        if (!pack.rights && !declared) continue;
        if (parsed.success) {
          const version = parsed.data.versions[input.version];
          pack.aiGenerated ||=
            parsed.data.ai_generated === true ||
            parsed.data.generation?.method === 'ai' ||
            version?.ai_generated === true ||
            version?.generation?.method === 'ai';
        }
        const rights: Omit<Rights, 'uses'> & { uses: string[]; attribution: string | null } = pack.rights ?? {
          uses: [...new Set(declared!.uses)],
          audience: declared!.audience,
          redistribution: declared!.redistribution,
          attribution: declared!.attribution ?? null,
        };
        pack.rights = rights;
        const discovered: Partial<Record<CatalogKind, number>> = {};
        const entries = await readdir(extractedPath, { recursive: true, withFileTypes: true });
        for (const entry of entries) {
          if (!entry.isFile()) continue;
          const file = join(entry.parentPath, entry.name);
          const local = relative(extractedPath, file);
          if (!local || isAbsolute(local) || local === '..' || local.startsWith('../')) continue;
          const kind = fileKind(local, input);
          if (!kind) continue;
          const sourcePath = join('packs', input.id, input.version, 'extracted', local);
          const id = `t1:${input.id}/file-${createHash('sha256').update(local).digest('hex').slice(0, 24)}@${input.version}`;
          const image = ['.png', '.webp', '.jpg', '.jpeg', '.gif'].includes(extname(local).toLowerCase());
          const previews = image && rights.uses.includes('in-game') ? { thumb: sourcePath } : {};
          const title =
            basename(local, extname(local))
              .replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
              .replaceAll(/[_-]+/g, ' ')
              .trim() || id;
          catalogue.assets.push({
            id,
            title,
            kind,
            pack: { id: pack.id, vendor: pack.vendor, title: pack.title, storeUrl: pack.storeUrl },
            license: pack.license,
            rights,
            aiGenerated: pack.aiGenerated,
            style: null,
            tags: [],
            previews: catalogMediaRefs(id, previews, rights.uses.includes('in-game')),
            usedIn: [],
            clips: [],
          });
          catalogue.recovered.set(id, { rights, previews, sourcePath });
          discovered[kind] = (discovered[kind] ?? 0) + 1;
        }
        for (const [kind, count] of Object.entries(discovered)) {
          const key = kind as CatalogKind;
          if (pack.counts[key] === undefined) pack.counts[key] = count;
        }
      } catch {
        /* Missing, unreadable, or unverified packs stay visible without exposing their files. */
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, pending.length) }, worker));
}

function fileKind(file: string, pack: CatalogPackInput): CatalogKind | undefined {
  const ext = extname(file).toLowerCase();
  const hints = `${pack.id} ${pack.title ?? ''} ${file}`.toLowerCase();
  if (['.mp3', '.ogg', '.wav', '.flac', '.m4a'].includes(ext)) {
    if (/\b(voice|voices|voiceover|dialogue|vocal)\b/.test(hints)) return 'voice';
    return /\b(music|track|soundtrack|song|jingle)\b/.test(hints) ? 'music' : 'sfx';
  }
  if (['.glb', '.gltf', '.fbx', '.obj'].includes(ext)) return /\banimations?\b/.test(hints) ? 'animation' : 'model';
  if (!['.png', '.webp', '.jpg', '.jpeg', '.gif'].includes(ext)) return;
  if (/(^|\/)(?:maps?|battle[ -]?maps?)(?:\/|$)/i.test(file)) return 'map';
  if (/\b(ui|interface|icons?)\b/.test(hints)) return 'ui-kit';
  if (/\b(effect|effects|vfx|explosion)\b/.test(hints)) return 'effect';
  if (/\b(tile|tiles|tileset)\b/.test(hints)) return 'tile';
  if (/\b(sheet|spritesheet|atlas)\b/.test(hints)) return 'sheet';
  return 'sprite';
}
