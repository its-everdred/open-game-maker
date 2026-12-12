import { buildIdPattern, jsonObject, slugPattern } from './library-check.js';
import type { OgmFs } from './update.js';

type ReadFs = Pick<OgmFs, 'list' | 'readText' | 'stat'>;

export interface InstalledGame {
  slug: string;
  gameId: string;
  buildId: string;
  title: string;
  version: string;
  kind: 'ogm' | 'rom';
  directory: string;
  installedAt: string;
  iconPath?: string;
}

export function readJson(fs: ReadFs, path: string, limit = 512 * 1024): unknown {
  try {
    const stat = fs.stat(path);
    if (stat && !stat.isDir && stat.size <= limit) {
      const text = fs.readText(path);
      if (text !== null) return JSON.parse(text) as unknown;
    }
  } catch {
    // An interrupted copy or unreadable file is treated as absent.
  }
  return null;
}

export function readPointer(fs: ReadFs, path: string, pattern: RegExp): string | null {
  try {
    const stat = fs.stat(path);
    if (!stat || stat.isDir || stat.size > 256) return null;
    const text = fs.readText(path)?.trim();
    return text && pattern.test(text) ? text : null;
  } catch {
    return null;
  }
}

function readBuild(fs: ReadFs, root: string, slug: string, pointer: string): InstalledGame | null {
  const folder = `${root}/games/${slug}`;
  const buildId = readPointer(fs, `${folder}/${pointer}`, buildIdPattern);
  if (!buildId) return null;
  const directory = `${folder}/${buildId}`;
  const stamp = jsonObject(readJson(fs, `${directory}/game.json`, 16 * 1024));
  const pak = jsonObject(readJson(fs, `${directory}/ogmpak.json`));
  if (
    stamp?.v !== 1 ||
    stamp.slug !== slug ||
    stamp.buildId !== buildId ||
    typeof stamp.title !== 'string' ||
    !stamp.title.trim() ||
    stamp.title.length > 200 ||
    typeof stamp.gameId !== 'string' ||
    !/^g_[\w-]{1,64}$/u.test(stamp.gameId) ||
    (stamp.kind !== 'ogm' && stamp.kind !== 'rom') ||
    pak?.v !== 1 ||
    pak.kind !== stamp.kind ||
    pak.profile !== 'mini'
  )
    return null;

  const entry = stamp.kind === 'ogm' ? pak.entry : jsonObject(pak.rom)?.file;
  const files = jsonObject(pak.files);
  if (
    typeof entry !== 'string' ||
    !files ||
    !Object.hasOwn(files, entry) ||
    (stamp.kind === 'ogm' && entry !== 'game.js')
  )
    return null;
  const iconPath =
    typeof pak.icon === 'string' &&
    Object.hasOwn(files, pak.icon) &&
    /^(?:[A-Za-z0-9_-][A-Za-z0-9._-]*\/)*[A-Za-z0-9_-][A-Za-z0-9._-]*\.png$/iu.test(pak.icon)
      ? pak.icon
      : undefined;
  return {
    slug,
    buildId,
    directory,
    gameId: stamp.gameId,
    title: stamp.title,
    kind: stamp.kind,
    version: typeof stamp.version === 'string' && stamp.version.length <= 24 ? stamp.version : buildId.slice(-6),
    iconPath,
    installedAt: typeof stamp.installedAt === 'string' ? stamp.installedAt : '',
  };
}

export function readLibrary(fs: ReadFs, root: string, log: (message: string) => void): InstalledGame[] {
  let slugs: string[];
  try {
    slugs = fs.list(`${root}/games`);
  } catch {
    return [];
  }
  const recent = readJson(fs, `${root}/data/recent.json`, 16 * 1024);
  const order = Array.isArray(recent) ? recent : [];
  const games: InstalledGame[] = [];
  for (const slug of slugs.filter((name) => slugPattern.test(name))) {
    const current = readBuild(fs, root, slug, 'current');
    if (current) {
      games.push(current);
      continue;
    }
    const previous = readBuild(fs, root, slug, 'previous');
    if (previous) games.push(previous);
    log(previous ? `Using previous build for ${slug}` : `Skipping invalid installed game ${slug}`);
  }
  const rank = (slug: string) => {
    const index = order.indexOf(slug);
    return index < 0 ? Infinity : index;
  };
  return games.sort(
    (left, right) =>
      rank(left.slug) - rank(right.slug) ||
      left.title.localeCompare(right.title) ||
      left.slug.localeCompare(right.slug),
  );
}
