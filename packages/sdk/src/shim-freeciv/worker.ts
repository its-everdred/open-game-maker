/** Options for the pinned local-worker Freeciv port, not Freeciv-web. */
export interface FreecivWorkerOptions {
  /** Create the build-controlled `server-worker.js` from the game frame. */
  createWorker(): Worker;
  /** Fresh, trusted files for each server start. The caller also owns client-side hydration. */
  files(): Readonly<Record<string, Uint8Array>>;
  maxFilesBytes: number;
  maxSaveBytes: number;
  onSave(bytes: Uint8Array): void;
  onError(error: Error): void;
  onExit?(code: number): void;
  /** Defaults to the frame's MessageChannel. */
  createChannel?(): MessageChannel;
}

/** Hooks to install on the client Module before loading the pinned port. */
export interface FreecivWorkerBridge {
  readonly hooks: {
    wgStartServer(args: string[]): boolean;
    wgStopServer(): void;
    wgServerExited(): boolean;
    wgPipe: { connect(port: number): MessagePort | null };
  };
  /** Requests a snapshot; a `snapshotted` reply does not mean that a save exists. */
  requestSnapshot(): boolean;
  /** Terminate the worker and release the client-side ports. Cannot be restarted. */
  dispose(): void;
}

function positiveLimit(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

function copyFiles(files: Readonly<Record<string, Uint8Array>>, limit: number) {
  const copies: Record<string, Uint8Array> = Object.create(null) as Record<string, Uint8Array>;
  const transfers: ArrayBuffer[] = [];
  let size = 0;
  for (const [path, bytes] of Object.entries(files)) {
    if (!path || path.includes('\0') || !(bytes instanceof Uint8Array)) throw new Error('Invalid Freeciv file');
    size += bytes.byteLength;
    if (!Number.isSafeInteger(size) || size > limit) throw new Error('Freeciv files exceed the configured limit');
    const copy = Uint8Array.from(bytes);
    copies[path] = copy;
    transfers.push(copy.buffer);
  }
  return { copies, transfers };
}

/**
 * Connect the page-side hooks to the port's single local server worker. This does not implement a game host or pause.
 */
export function createFreecivWorkerBridge(options: FreecivWorkerOptions): FreecivWorkerBridge {
  if (!positiveLimit(options.maxFilesBytes) || !positiveLimit(options.maxSaveBytes)) {
    throw new Error('Invalid Freeciv byte limit');
  }

  let worker: Worker | undefined;
  let listeningPort: number | undefined;
  let disposed = false;
  const ports = new Set<MessagePort>();

  function stop(): void {
    const current = worker;
    worker = undefined;
    listeningPort = undefined;
    if (current) {
      current.onmessage = null;
      current.onerror = null;
      current.onmessageerror = null;
      current.terminate();
    }
    for (const port of ports) port.close();
    ports.clear();
  }

  function fail(message: string): void {
    stop();
    options.onError(new Error(message));
  }

  const hooks: FreecivWorkerBridge['hooks'] = {
    wgStartServer(args) {
      if (disposed || worker) return false;
      try {
        if (!Array.isArray(args) || args.some((arg) => typeof arg !== 'string')) {
          throw new Error('Invalid Freeciv server arguments');
        }
        const { copies, transfers } = copyFiles(options.files(), options.maxFilesBytes);
        const current = options.createWorker();
        worker = current;
        current.onmessage = (event: MessageEvent<unknown>) => {
          if (worker !== current || !event.data || typeof event.data !== 'object') return;
          const message = event.data as { type?: unknown; port?: unknown; bytes?: unknown; code?: unknown };
          if (message.type === 'listening') {
            if (
              typeof message.port === 'number' &&
              Number.isInteger(message.port) &&
              message.port >= 0 &&
              message.port <= 65535
            ) {
              listeningPort = message.port;
            }
          } else if (message.type === 'saved') {
            if (
              !(message.bytes instanceof Uint8Array) ||
              !message.bytes.byteLength ||
              message.bytes.byteLength > options.maxSaveBytes
            ) {
              options.onError(new Error('Invalid or oversized Freeciv save'));
              return;
            }
            options.onSave(Uint8Array.from(message.bytes));
          } else if (message.type === 'exit') {
            const code = typeof message.code === 'number' && Number.isSafeInteger(message.code) ? message.code : -1;
            stop();
            options.onExit?.(code);
          }
        };
        current.onerror = (event) => {
          if (worker !== current) return;
          event.preventDefault();
          fail('Freeciv server worker failed');
        };
        current.onmessageerror = () => {
          if (worker === current) fail('Freeciv server worker message failed');
        };
        current.postMessage({ type: 'start', args: [...args], files: copies }, transfers);
        return true;
      } catch (error) {
        stop();
        options.onError(error instanceof Error ? error : new Error('Freeciv server could not start'));
        return false;
      }
    },
    wgStopServer: stop,
    wgServerExited: () => !worker,
    wgPipe: {
      connect(port) {
        const current = worker;
        if (!current || listeningPort !== port) return null;
        let channel: MessageChannel | undefined;
        try {
          channel = options.createChannel?.() ?? new MessageChannel();
          current.postMessage({ type: 'connect', port: channel.port2 }, [channel.port2]);
          ports.add(channel.port1);
          return channel.port1;
        } catch {
          channel?.port1.close();
          channel?.port2.close();
          fail('Freeciv server connection failed');
          return null;
        }
      },
    },
  };

  return {
    hooks,
    requestSnapshot() {
      if (!worker) return false;
      try {
        worker.postMessage({ type: 'snapshot' });
        return true;
      } catch {
        fail('Freeciv snapshot request failed');
        return false;
      }
    },
    dispose() {
      disposed = true;
      stop();
    },
  };
}
