import { lstat, readdir, realpath, stat } from 'node:fs/promises';
import { extname, isAbsolute, join, relative } from 'node:path';

import {
  atlasExtractedRoot,
  cardById,
  isAtlasSpriteId,
  readAtlasRgba,
  type CatalogIndex,
  type CatalogMediaRole,
} from '@ogm/asset-cards';
import { Hono } from 'hono';
import sharp from 'sharp';

import { requirePrincipal } from '../app/principal.js';
import type { ApiBindings } from '../app/types.js';
import { streamMedia, type MediaFile } from './byte-range.js';

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.fbx': 'application/octet-stream',
  '.obj': 'text/plain',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};
const PREVIEWS = new Set(['thumb', 'sheet', 'waveform', 'clip', 'phone', 'specimen', 'diorama', 'loop']);

/** Some older cards omit one vendor wrapper directory. Accept only a unique suffix match. */
async function safeSourceFile(root: string, path: string | undefined): Promise<MediaFile | undefined> {
  if (!path) return;
  const match = /^(packs\/[a-z0-9][a-z0-9-]*\/[^/]+\/extracted)\/(.+)$/.exec(path);
  if (!match || match[1]!.split('/').includes('..') || match[2]!.split('/').includes('..')) return;
  try {
    const base = await realpath(root);
    const extracted = join(base, match[1]!);
    const [info, resolved] = await Promise.all([lstat(extracted), realpath(extracted)]);
    const within = relative(base, resolved);
    if (!info.isDirectory() || info.isSymbolicLink() || within.startsWith('..') || isAbsolute(within)) return;
    const contained = (file: MediaFile | undefined) => {
      if (!file) return undefined;
      const local = relative(resolved, file.path);
      return local.startsWith('..') || isAbsolute(local) ? undefined : file;
    };
    const direct = contained(await safeMediaFile(root, path));
    if (direct) return direct;
    const entries = await readdir(resolved, { recursive: true });
    const matches = entries.filter((entry) => entry === match[2] || entry.endsWith(`/${match[2]}`));
    if (matches.length !== 1) return;
    return contained(await safeMediaFile(root, join(match[1]!, matches[0]!)));
  } catch {
    return;
  }
}

export async function safeMediaFile(root: string, path: string | undefined): Promise<MediaFile | undefined> {
  if (!path || isAbsolute(path) || path.split(/[\\/]/).includes('..')) return;
  const mime = MIME[extname(path).toLowerCase()];
  if (!mime) return;
  try {
    const base = await realpath(root);
    const candidate = join(base, path);
    const [info, resolved] = await Promise.all([lstat(candidate), realpath(candidate)]);
    const within = relative(base, resolved);
    if (!info.isFile() || info.isSymbolicLink() || within.startsWith('..') || isAbsolute(within)) return;
    return { path: resolved, bytes: (await stat(resolved)).size, mime };
  } catch {
    return;
  }
}

async function atlasThumbnail(
  root: string,
  id: string,
  cards: NonNullable<CatalogIndex['atlas']>['cards'],
): Promise<Response | undefined> {
  if (!isAtlasSpriteId(id)) return;
  const card = cardById(root, cards, id);
  const collection = card?.collection ? cards.collections[card.collection] : undefined;
  if (
    !card ||
    !card.resolved.rights.uses.length ||
    card.status === 'quarantined' ||
    card.status === 'rejected' ||
    collection?.status === 'quarantined' ||
    collection?.status === 'rejected'
  )
    return;
  try {
    const base = await realpath(root);
    const extracted = atlasExtractedRoot(base);
    if ((await realpath(extracted)) !== extracted) return;
    for (const name of ['tokens.npy', 'palette.npy']) {
      const path = join(extracted, name);
      const [info, resolved] = await Promise.all([lstat(path), realpath(path)]);
      if (!info.isFile() || info.isSymbolicLink() || resolved !== path) return;
    }
    const row = Number(id.slice(id.lastIndexOf('/') + 1, id.lastIndexOf('@')));
    const pixels = readAtlasRgba(extracted, row);
    const png = await sharp(pixels, { raw: { width: 16, height: 16, channels: 4 } })
      .png()
      .toBuffer();
    return new Response(new Uint8Array(png), {
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=300' },
    });
  } catch {
    return;
  }
}

/** Resolve the same rights-checked media for playback and derived previews. */
export async function resolveCatalogMediaFile(
  assetsRoot: string,
  catalogue: CatalogIndex,
  id: string,
  role: string,
): Promise<MediaFile | undefined> {
  const recovered = catalogue.recovered.get(id);
  const clipThumb = /^clip-thumb-(0|[1-9]\d*)$/.exec(role);
  const sourceFile = /^source-file-(0|[1-9]\d*)$/.exec(role);
  let file: MediaFile | undefined;
  if (recovered?.rights.uses.length) {
    if (clipThumb && !recovered.rights.uses.includes('in-game') && !recovered.sourcePath) return undefined;
    const path =
      role === 'source' && recovered.rights.uses.includes('in-game')
        ? recovered.sourcePath
        : sourceFile && recovered.rights.uses.includes('in-game')
          ? recovered.sourceFiles?.[Number(sourceFile[1])]
          : clipThumb
            ? recovered.clipThumbs?.[Number(clipThumb[1])]
            : PREVIEWS.has(role)
              ? recovered.previews[role as Exclude<CatalogMediaRole, 'source'>]
              : undefined;
    file =
      role === 'source' || sourceFile ? await safeSourceFile(assetsRoot, path) : await safeMediaFile(assetsRoot, path);
    if (file && clipThumb && path) {
      const match = /^packs\/([a-z0-9][a-z0-9-]*)\//.exec(path);
      try {
        if (!match) throw new Error('Invalid pack path');
        const base = await realpath(assetsRoot);
        const expectedPack = join(base, 'packs', match[1]!);
        const pack = await realpath(expectedPack);
        const withinPack = relative(pack, file.path);
        const info = await stat(file.path);
        if (pack !== expectedPack || withinPack.startsWith('..') || isAbsolute(withinPack) || info.nlink !== 1)
          file = undefined;
      } catch {
        file = undefined;
      }
    }
    if (file && role !== 'source' && !recovered.rights.uses.includes('in-game') && recovered.sourcePath) {
      const source = await safeSourceFile(assetsRoot, recovered.sourcePath);
      if (!source) file = undefined;
      else {
        const [previewStat, sourceStat] = await Promise.all([stat(file.path), stat(source.path)]).catch(() => []);
        if (!previewStat || !sourceStat || (previewStat.dev === sourceStat.dev && previewStat.ino === sourceStat.ino))
          file = undefined;
      }
    }
  }
  return file;
}

export function catalogMediaRoutes(
  assetsRoot: string | undefined,
  index: () => Promise<CatalogIndex | undefined>,
): Hono<ApiBindings> {
  return new Hono<ApiBindings>().get('/assets/:id/media/:role', async (c) => {
    requirePrincipal(c, ['user']);
    if (!assetsRoot) return c.json({ error: 'not_found' }, 404);
    const catalogue = await index().catch(() => undefined);
    if (!catalogue) return c.json({ error: 'catalog_unavailable' }, 503);
    const cards = catalogue?.atlas?.cards;
    if (!cards) return c.json({ error: 'not_found' }, 404);
    if (c.req.param('role') === 'thumb') {
      const thumbnail = await atlasThumbnail(assetsRoot, c.req.param('id'), cards);
      if (thumbnail) return thumbnail;
    }
    const file = await resolveCatalogMediaFile(assetsRoot, catalogue, c.req.param('id'), c.req.param('role'));
    if (!file) return c.json({ error: 'not_found' }, 404);
    return streamMedia(file, c.req.header('range'));
  });
}
