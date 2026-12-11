import { validOwnedDataFiles, validRelativePath, type OwnedDataFile } from './validation.js';

/** Minimal Emscripten FS interface. WORKERFS is read-only and is only available in a worker. */
export interface OwnedDataWorkerFs {
  mkdir(path: string): unknown;
  mkdirTree(path: string): unknown;
  mount(type: unknown, options: { blobs: { name: string; data: Blob }[] }, mountpoint: string): unknown;
  unmount(path: string): void;
  rmdir(path: string): void;
}

function validAbsolutePath(path: string): boolean {
  return path.startsWith('/') && validRelativePath(path.slice(1));
}

function validMountPath(path: string): boolean {
  return (
    validAbsolutePath(path) &&
    !['dev', 'proc', 'sys', 'tmp', 'home', 'persistent'].includes(
      path.slice(1).split('/')[0]!.normalize('NFC').toLowerCase(),
    )
  );
}

function overlaps(a: string, b: string): boolean {
  a = a.normalize('NFC').toLowerCase().normalize('NFC');
  b = b.normalize('NFC').toLowerCase().normalize('NFC');
  return a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
}

/**
 * Mount a host-selected pack on a new WORKERFS directory. Filesystem writes to WORKERFS fail rather than entering an
 * IndexedDB save. The adapter must export only its declared savePaths and must never serialize the data mount itself;
 * arbitrary game code remains trusted and could still explicitly copy bytes into a save or a network message.
 */
export function mountOwnedData(
  fs: OwnedDataWorkerFs,
  options: {
    workerFs: unknown;
    mount: string;
    files: readonly OwnedDataFile[];
    maxBytes: number;
    savePaths: readonly string[];
  },
): () => void {
  if (
    typeof document !== 'undefined' ||
    typeof (globalThis as { FileReaderSync?: unknown }).FileReaderSync !== 'function' ||
    options.workerFs == null ||
    !validMountPath(options.mount) ||
    !Array.isArray(options.savePaths) ||
    options.savePaths.some((path) => !validAbsolutePath(path) || overlaps(path, options.mount)) ||
    !validOwnedDataFiles(options.files, options.maxBytes)
  )
    throw new Error('Cannot mount owned data');
  // Parent directories may be absent; the final directory must be fresh so no existing data is hidden.
  const parent = options.mount.slice(0, options.mount.lastIndexOf('/'));
  if (parent) fs.mkdirTree(parent);
  fs.mkdir(options.mount);
  try {
    fs.mount(
      options.workerFs,
      { blobs: options.files.map(({ path, blob }) => ({ name: path, data: blob })) },
      options.mount,
    );
  } catch (error) {
    fs.rmdir(options.mount);
    throw error;
  }
  let mounted = true;
  return () => {
    if (!mounted) return;
    fs.unmount(options.mount);
    fs.rmdir(options.mount);
    mounted = false;
  };
}
