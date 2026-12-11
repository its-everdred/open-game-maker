/** A host-selected binding, not a grant supplied by a game manifest. */
export interface OwnedDataBinding {
  accountId: string;
  /** A new value for every sign-in, including when the same account signs in again. */
  sessionEpoch: string;
  gameId: string;
  buildId: string;
  packId: string;
}

export interface OwnedDataFile {
  path: string;
  blob: Blob;
}

export interface OwnedDataHandoffOptions {
  iframe: HTMLIFrameElement;
  binding: OwnedDataBinding;
  /** Current signed-in account and mounted game. A missing or changed value revokes the handoff. */
  current(): OwnedDataBinding | undefined;
  /** True only after the iframe's initial load event. Register that event before inserting the iframe. */
  initialDocumentLoaded(): boolean;
  /** Check a host-owned allowlist for this exact game, build and pack. Never trust the game's own declaration here. */
  authorize(binding: OwnedDataBinding): boolean;
  /** Reads only the selected account's local files. This may take time; authorization is checked again afterwards. */
  load(): Promise<readonly OwnedDataFile[]>;
  /**
   * Transfer this port over the already-authenticated, document-bound game bridge. The bridge must own the port transfer;
   * a WindowProxy/postMessage handoff is NOT equivalent, because the iframe may navigate between check and delivery.
   * The caller must fail closed if its bridge cannot transfer a port. No files are sent through the JSON bridge.
   */
  openPort(port: MessagePort): void;
  maxBytes: number;
  signal?: AbortSignal;
  timeoutMs?: number;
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

function validateFiles(files: readonly OwnedDataFile[], maxBytes: number): void {
  if (
    !Number.isSafeInteger(maxBytes) ||
    maxBytes <= 0 ||
    !Array.isArray(files) ||
    files.length < 1 ||
    files.length > 10_000
  )
    throw new Error('Invalid owned data');
  let total = 0;
  const names = new Set<string>();
  for (const file of files) {
    if (
      !file ||
      typeof file.path !== 'string' ||
      file.path.length > 256 ||
      !file.path.split('/').every(safePart) ||
      !(file.blob instanceof Blob) ||
      !Number.isSafeInteger(file.blob.size) ||
      file.blob.size < 0 ||
      file.blob.size > 4 * 1024 ** 3
    )
      throw new Error('Invalid owned data');
    total += file.blob.size;
    const key = canonical(file.path);
    if (!Number.isSafeInteger(total) || total > maxBytes || names.has(key)) throw new Error('Invalid owned data');
    names.add(key);
  }
  // WORKERFS creates parent directories from names; a file cannot simultaneously be a directory.
  for (const path of names) {
    const parts = path.split('/');
    for (let i = 1; i < parts.length; i++) {
      if (names.has(parts.slice(0, i).join('/'))) throw new Error('Invalid owned data');
    }
  }
}

function sameBinding(a: OwnedDataBinding | undefined, b: OwnedDataBinding): boolean {
  return (
    !!a &&
    a.accountId === b.accountId &&
    a.sessionEpoch === b.sessionEpoch &&
    a.gameId === b.gameId &&
    a.buildId === b.buildId &&
    a.packId === b.packId
  );
}

/**
 * Deliver a locally selected pack to one already-authenticated opaque game document. Files are Blob snapshots, sent over
 * a dedicated port rather than through saves or the JSON bridge. The receiving game remains trusted code: a host cannot
 * stop a game from copying files it was intentionally given. A load, disposal, account switch, or revoked approval ends
 * the operation; callers must abort on disposal, including before loading has completed.
 */
export function handoffOwnedData(options: OwnedDataHandoffOptions): Promise<void> {
  const { iframe } = options;
  const binding = { ...options.binding };
  const initialSource = iframe.src;
  const initialWindow = iframe.contentWindow;
  const initialSandbox = iframe.getAttribute('sandbox')?.split(/\s+/u) ?? [];
  const permitted = () =>
    Object.values(binding).every((value) => typeof value === 'string' && value.length > 0) &&
    iframe.isConnected &&
    options.initialDocumentLoaded() &&
    !!initialWindow &&
    iframe.contentWindow === initialWindow &&
    iframe.src === initialSource &&
    initialSandbox.includes('allow-scripts') &&
    !initialSandbox.includes('allow-same-origin') &&
    iframe.getAttribute('sandbox')?.split(/\s+/u).includes('allow-same-origin') === false &&
    sameBinding(options.current(), binding) &&
    options.authorize(binding);

  return new Promise<void>((resolve, reject) => {
    let settled = false;
    let dataPort: MessagePort | undefined;
    let peerPort: MessagePort | undefined;
    let state: 'loading' | 'ready' | 'sent' = 'loading';
    const cleanup = () => {
      iframe.removeEventListener('load', navigated);
      options.signal?.removeEventListener('abort', cancelled);
      clearTimeout(timer);
      dataPort?.close();
      peerPort?.close();
    };
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) reject(error);
      else resolve();
    };
    const cancelled = () => finish(new Error('Owned data handoff cancelled'));
    const navigated = () => finish(new Error('Game frame navigated'));
    const guard = () => {
      try {
        return !settled && !options.signal?.aborted && permitted();
      } catch {
        return false;
      }
    };

    const timer = setTimeout(() => finish(new Error('Owned data handoff timed out')), options.timeoutMs ?? 30_000);
    if (!guard()) return finish(new Error('Owned data handoff not authorized'));
    iframe.addEventListener('load', navigated);
    options.signal?.addEventListener('abort', cancelled, { once: true });

    void (async () => {
      try {
        const files = (await options.load()).map(({ path, blob }) => ({ path, blob }));
        if (!guard()) return finish(new Error('Owned data handoff not authorized'));
        validateFiles(files, options.maxBytes);
        const channel = new MessageChannel();
        dataPort = channel.port1;
        peerPort = channel.port2;
        dataPort.onmessage = ({ data }: MessageEvent<unknown>) => {
          if (!guard()) return finish(new Error('Owned data handoff not authorized'));
          if (typeof data !== 'object' || data === null || !('type' in data))
            return finish(new Error('Invalid owned data response'));
          if (data.type === 'owned-data.ready' && state === 'ready') {
            state = 'sent';
            try {
              dataPort!.postMessage({ type: 'owned-data.files', packId: binding.packId, files });
            } catch {
              finish(new Error('Owned data transfer failed'));
            }
          } else if (data.type === 'owned-data.accepted' && state === 'sent') finish();
          else finish(new Error('Invalid owned data response'));
        };
        dataPort.onmessageerror = () => finish(new Error('Owned data transfer failed'));
        dataPort.start();
        state = 'ready';
        if (!guard()) return finish(new Error('Owned data handoff not authorized'));
        options.openPort(peerPort);
        // The sender no longer owns the transferred peer. Do not close it in normal cleanup.
        peerPort = undefined;
      } catch {
        finish(new Error('Owned data handoff failed'));
      }
    })();
  });
}
