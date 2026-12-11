type Pending = {
  id: string;
  path: string;
  resolve: (bytes: ArrayBuffer) => void;
  reject: (error: Error) => void;
  timer?: ReturnType<typeof setTimeout>;
  limit: number;
  maximum: number;
};
const MAX_IN_FLIGHT = 200;
const MAX_REQUESTS = 4096;
const REQUEST_TIMEOUT_MS = 60_000;
const CHANNEL_TIMEOUT_MS = 300_000;
const SMALL_ASSET_LIMIT = 32 * 1024 * 1024;
const LARGE_ASSET_LIMIT = 128 * 1024 * 1024;

/** Read bytes over the port given to one opaque game frame. */
export function createAssetClient(port: MessagePort): {
  read(path: string, maximumBytes?: number): Promise<ArrayBuffer>;
  close(): void;
} {
  const pending = new Map<string, Pending>();
  const queue: Pending[] = [];
  let sequence = 0;
  let closed = false;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  const fail = (request: Pending) => request.reject(new Error('Asset channel closed'));
  const close = () => {
    if (closed) return;
    closed = true;
    clearTimeout(watchdog);
    port.onmessage = null;
    port.close();
    for (const request of pending.values()) {
      clearTimeout(request.timer);
      fail(request);
    }
    for (const request of queue) fail(request);
    pending.clear();
    queue.length = 0;
  };
  const watch = () => {
    clearTimeout(watchdog);
    watchdog = pending.size || queue.length ? setTimeout(close, CHANNEL_TIMEOUT_MS) : undefined;
  };
  const pump = () => {
    while (!closed && pending.size < MAX_IN_FLIGHT && queue.length) {
      const request = queue.shift()!;
      pending.set(request.id, request);
      try {
        port.postMessage({ id: request.id, path: request.path, limit: request.limit });
      } catch {
        close();
        return;
      }
    }
    if (!watchdog && pending.size) watch();
  };
  port.onmessage = (event: MessageEvent<unknown>) => {
    const data = event.data as {
      type?: unknown;
      id?: unknown;
      status?: unknown;
      body?: unknown;
      nonce?: unknown;
    } | null;
    if (data?.type === 'closed') return close();
    if (!data || typeof data.id !== 'string') return;
    const request = pending.get(data.id);
    if (!request) return;
    if (data.type === 'started' || data.type === 'progress') {
      clearTimeout(request.timer);
      request.timer = setTimeout(close, REQUEST_TIMEOUT_MS);
      watch();
      return;
    }
    pending.delete(data.id);
    clearTimeout(request.timer);
    if (data.status === 413 && request.limit < request.maximum) {
      request.limit = request.maximum;
      queue.unshift(request);
      watch();
      pump();
      return;
    }
    if (
      data.status === 200 &&
      typeof data.nonce === 'string' &&
      Object.prototype.toString.call(data.body) === '[object ArrayBuffer]'
    ) {
      try {
        port.postMessage({ ack: data.id, nonce: data.nonce });
      } catch {
        request.reject(new Error('Asset channel closed'));
        close();
        return;
      }
      request.resolve(data.body as ArrayBuffer);
    } else request.reject(new Error('Asset unavailable'));
    watch();
    pump();
  };
  port.start();
  return {
    read(path, maximumBytes = LARGE_ASSET_LIMIT) {
      if (closed) return Promise.reject(new Error('Asset channel closed'));
      if (!Number.isSafeInteger(maximumBytes) || maximumBytes < 1 || maximumBytes > LARGE_ASSET_LIMIT)
        return Promise.reject(new Error('Invalid asset size limit'));
      if (pending.size + queue.length >= MAX_REQUESTS) return Promise.reject(new Error('Too many asset requests'));
      const id = String(sequence++);
      return new Promise<ArrayBuffer>((resolve, reject) => {
        queue.push({
          id,
          path,
          resolve,
          reject,
          limit: Math.min(SMALL_ASSET_LIMIT, maximumBytes),
          maximum: maximumBytes,
        });
        pump();
      });
    },
    close,
  };
}
