export interface OwnedDataFile {
  path: string;
  blob: Blob;
}

export interface OwnedDataPack {
  packId: string;
  files: OwnedDataFile[];
}

const canonical = (path: string) => path.normalize('NFC').toLowerCase().normalize('NFC');
const reservedParts = new Set([...Object.getOwnPropertyNames(Object.prototype), 'prototype'].map(canonical));
const safePart = (part: string) =>
  part !== '' &&
  part.length <= 255 &&
  part !== '.' &&
  part !== '..' &&
  !reservedParts.has(canonical(part)) &&
  !Array.from(part).some((character) => {
    const code = character.charCodeAt(0);
    return (
      character === '\\' || code <= 31 || code === 127 || (character.length === 1 && code >= 0xd800 && code <= 0xdfff)
    );
  });

export function validRelativePath(path: string): boolean {
  return path.length > 0 && path.length <= 256 && path.split('/').every(safePart);
}

/** Reject paths WORKERFS cannot safely materialize and bound the size before handing a pack to an engine. */
export function validOwnedDataFiles(files: readonly OwnedDataFile[], maxBytes: number): boolean {
  if (
    !Number.isSafeInteger(maxBytes) ||
    maxBytes <= 0 ||
    !Array.isArray(files) ||
    files.length < 1 ||
    files.length > 10_000
  )
    return false;
  let total = 0;
  const names = new Set<string>();
  for (const file of files) {
    if (
      !file ||
      typeof file.path !== 'string' ||
      !validRelativePath(file.path) ||
      !(file.blob instanceof Blob) ||
      !Number.isSafeInteger(file.blob.size) ||
      file.blob.size < 0 ||
      file.blob.size > 4 * 1024 ** 3 ||
      names.has(canonical(file.path))
    )
      return false;
    total += file.blob.size;
    if (!Number.isSafeInteger(total) || total > maxBytes) return false;
    names.add(canonical(file.path));
  }
  for (const path of names) {
    const parts = path.split('/');
    for (let i = 1; i < parts.length; i++) if (names.has(parts.slice(0, i).join('/'))) return false;
  }
  return true;
}

/**
 * Called only for a port received on the authenticated document-bound host bridge. Never accept a port from a generic
 * window message: the game must know that the sender is its own host. Blobs stay separate from save and report payloads.
 */
export function receiveOwnedDataPort(
  port: MessagePort,
  options: { packId: string; maxBytes: number; signal?: AbortSignal; timeoutMs?: number },
): Promise<OwnedDataPack> {
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (error?: Error, pack?: OwnedDataPack) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', abort);
      port.close();
      if (error) reject(error);
      else resolve(pack!);
    };
    const abort = () => finish(new Error('Owned data transfer cancelled'));
    const timer = setTimeout(() => finish(new Error('Owned data transfer timed out')), options.timeoutMs ?? 30_000);
    if (options.signal?.aborted) return abort();
    options.signal?.addEventListener('abort', abort, { once: true });
    port.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (
        typeof data !== 'object' ||
        data === null ||
        !('type' in data) ||
        data.type !== 'owned-data.files' ||
        !('packId' in data) ||
        data.packId !== options.packId ||
        !('files' in data) ||
        !Array.isArray(data.files) ||
        !validOwnedDataFiles(data.files as OwnedDataFile[], options.maxBytes)
      )
        return finish(new Error('Invalid owned data'));
      const pack: OwnedDataPack = {
        packId: options.packId,
        files: (data.files as OwnedDataFile[]).map(({ path, blob }) => ({ path, blob })),
      };
      try {
        port.postMessage({ type: 'owned-data.accepted' });
        finish(undefined, pack);
      } catch {
        finish(new Error('Owned data transfer failed'));
      }
    };
    port.onmessageerror = () => finish(new Error('Owned data transfer failed'));
    try {
      port.start();
      port.postMessage({ type: 'owned-data.ready' });
    } catch {
      finish(new Error('Owned data transfer failed'));
    }
  });
}
