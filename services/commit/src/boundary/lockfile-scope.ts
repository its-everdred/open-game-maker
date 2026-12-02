import { isDeepStrictEqual } from 'node:util';
import { parse } from 'yaml';

type MapValue = Record<string, unknown>;

function object(value: unknown): MapValue {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('expected mapping');
  return value as MapValue;
}

/* Strip pnpm's peer context only from resolved versions; declarations and all other data remain exact. */
function withoutPeers(value: unknown): MapValue {
  const result = { ...object(value) };
  for (const field of ['dependencies', 'devDependencies', 'optionalDependencies']) {
    if (result[field] === undefined) continue;
    result[field] = Object.fromEntries(
      Object.entries(object(result[field])).map(([name, raw]) => {
        if (typeof raw === 'string') return [name, raw.replace(/\(.*/u, '')];
        const entry = { ...object(raw) };
        if (typeof entry.version !== 'string') throw new Error('invalid dependency');
        entry.version = entry.version.replace(/\(.*/u, '');
        return [name, entry];
      }),
    );
  }
  return result;
}

function dependencies(value: unknown): Array<[string, string]> {
  const entry = object(value);
  return ['dependencies', 'devDependencies', 'optionalDependencies'].flatMap((field) => {
    if (entry[field] === undefined) return [];
    return Object.entries(object(entry[field])).map(([name, reference]) => {
      const version = typeof reference === 'string' ? reference : object(reference).version;
      if (typeof version !== 'string') throw new Error('invalid dependency reference');
      return [name, version] as [string, string];
    });
  });
}

function reachable(importer: unknown, snapshots: MapValue): Set<string> {
  const found = new Set<string>();
  const queue = dependencies(importer);
  while (queue.length) {
    const [name, version] = queue.pop()!;
    if (version.startsWith('link:')) continue;
    const normal = `${name}@${version}`;
    const key = normal in snapshots ? normal : version;
    if (found.has(key)) continue;
    const snapshot = snapshots[key];
    if (snapshot === undefined) throw new Error('missing dependency snapshot');
    found.add(key);
    queue.push(...dependencies(snapshot));
  }
  return found;
}

function equivalentSnapshot(
  old: unknown,
  next: unknown,
  optionalPeers: Set<string>,
  reachableNames: Set<string>,
): boolean {
  const before = object(withoutPeers(old));
  const after = object(withoutPeers(next));
  const oldOptional = before.optionalDependencies === undefined ? {} : object(before.optionalDependencies);
  const newOptional = after.optionalDependencies === undefined ? {} : object(after.optionalDependencies);
  for (const name of new Set([...Object.keys(oldOptional), ...Object.keys(newOptional)])) {
    if (isDeepStrictEqual(oldOptional[name], newOptional[name])) continue;
    const version = newOptional[name] ?? oldOptional[name];
    if (!optionalPeers.has(name) || !reachableNames.has(`${name}@${version}`)) {
      return false;
    }
    delete oldOptional[name];
    delete newOptional[name];
  }
  if (!Object.keys(oldOptional).length) delete before.optionalDependencies;
  if (!Object.keys(newOptional).length) delete after.optionalDependencies;
  return isDeepStrictEqual(before, after);
}

function peerTokens(key: string): Set<string> {
  return new Set([...key.matchAll(/\(([^()]+)/gu)].map((match) => match[1]!));
}

/** Fail closed unless only the selected importer's graph and pnpm peer contexts can have changed. */
export function scopedLockfile(baseText: string, headText: string, gamePath: string, manifestText?: string): boolean {
  try {
    if (baseText.length > 2_000_000 || headText.length > 2_000_000) return false;
    const base = object(parse(baseText, { maxAliasCount: 0 }));
    const head = object(parse(headText, { maxAliasCount: 0 }));
    if (base.lockfileVersion !== '9.0' || head.lockfileVersion !== '9.0') return false;
    const {
      importers: beforeValue,
      packages: beforePackagesValue,
      snapshots: beforeSnapshotsValue,
      ...beforeRest
    } = base;
    const { importers: afterValue, packages: afterPackagesValue, snapshots: afterSnapshotsValue, ...afterRest } = head;
    if (!isDeepStrictEqual(beforeRest, afterRest)) return false;
    const before = object(beforeValue),
      after = object(afterValue);
    if (!(gamePath in after)) return false;
    if (manifestText !== undefined) {
      const manifest = object(JSON.parse(manifestText) as unknown);
      const importer = object(after[gamePath]);
      for (const section of ['dependencies', 'devDependencies', 'optionalDependencies']) {
        const declared = manifest[section] === undefined ? {} : object(manifest[section]);
        const locked = importer[section] === undefined ? {} : object(importer[section]);
        if (!isDeepStrictEqual(Object.keys(declared).sort(), Object.keys(locked).sort())) return false;
        for (const [name, specifier] of Object.entries(declared)) {
          if (object(locked[name]).specifier !== specifier) return false;
        }
      }
    }
    const owners = new Set([...Object.keys(before), ...Object.keys(after)]);
    for (const owner of owners) {
      if (
        owner !== gamePath &&
        (!(owner in before) ||
          !(owner in after) ||
          !isDeepStrictEqual(withoutPeers(before[owner]), withoutPeers(after[owner])))
      )
        return false;
    }
    const oldPackages = object(beforePackagesValue),
      packages = object(afterPackagesValue);
    const oldSnapshots = object(beforeSnapshotsValue),
      snapshots = object(afterSnapshotsValue);
    if ([oldPackages, packages, oldSnapshots, snapshots].some((entries) => Object.keys(entries).length > 20_000)) {
      return false;
    }
    const protectedPackages = new Set<string>();
    for (const [owner, importer] of Object.entries(before)) {
      if (owner === gamePath) continue;
      for (const key of reachable(importer, oldSnapshots)) protectedPackages.add(key.replace(/\(.*/u, ''));
    }
    for (const [key, value] of Object.entries(oldPackages)) {
      if (!(key in packages)) {
        if (protectedPackages.has(key)) return false;
      } else if (!isDeepStrictEqual(value, packages[key])) return false;
    }
    const selected = reachable(after[gamePath], snapshots);
    const selectedBase = new Set([...selected].map((key) => key.replace(/\(.*/u, '')));
    const beforeSelected = new Set<string>();
    if (gamePath in before) {
      for (const key of reachable(before[gamePath], oldSnapshots)) beforeSelected.add(key.replace(/\(.*/u, ''));
    }
    const selectedChanges = new Set([
      ...[...selectedBase].filter((key) => !beforeSelected.has(key)),
      ...[...beforeSelected].filter((key) => !selectedBase.has(key)),
    ]);
    for (const [owner, importer] of Object.entries(after)) {
      if (owner !== gamePath) reachable(importer, snapshots);
    }
    const oldByBase = new Map<string, Array<{ key: string; value: unknown }>>();
    for (const [key, value] of Object.entries(oldSnapshots)) {
      const plain = key.replace(/\(.*/u, '');
      const versions = oldByBase.get(plain) ?? [];
      if (versions.length >= 64) return false;
      versions.push({ key, value });
      oldByBase.set(plain, versions);
    }
    for (const [key, value] of Object.entries(snapshots)) {
      const plain = key.replace(/\(.*/u, '');
      const old = oldByBase.get(plain);
      if (!old) {
        if (!selected.has(key)) return false;
        continue;
      }
      const metadata = packages[plain] === undefined ? {} : object(packages[plain]);
      const peerMeta = metadata.peerDependenciesMeta === undefined ? {} : object(metadata.peerDependenciesMeta);
      const declaredPeers = metadata.peerDependencies === undefined ? {} : object(metadata.peerDependencies);
      const optionalPeers = new Set(
        Object.entries(peerMeta)
          .filter(([name, spec]) => name in declaredPeers && object(spec).optional === true)
          .map(([name]) => name),
      );
      if (
        !old.some((entry) => {
          const previous = peerTokens(entry.key);
          const current = peerTokens(key);
          const changed = [
            ...[...current].filter((peer) => !previous.has(peer)),
            ...[...previous].filter((peer) => !current.has(peer)),
          ];
          return (
            changed.every((peer) => selectedChanges.has(peer)) &&
            equivalentSnapshot(entry.value, value, optionalPeers, selectedChanges)
          );
        })
      )
        return false;
    }
    if (Object.keys(packages).some((key) => !(key in oldPackages) && !selectedBase.has(key))) return false;
    return true;
  } catch {
    return false;
  }
}
