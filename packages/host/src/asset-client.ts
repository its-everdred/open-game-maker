type Pending = {
  id: string;
  path: string;
  resolve: (result: AssetResult) => void;
  reject: (error: unknown) => void;
  timer?: ReturnType<typeof setTimeout>;
  limit: number;
  maximum: number;
  canceled?: boolean;
  detach?: () => void;
  method: 'GET' | 'HEAD';
  range?: string;
};
export type AssetResult = { status: number; headers: Record<string, string>; body: ArrayBuffer };
export type AssetRequestOptions = {
  method: 'GET' | 'HEAD';
  range?: string;
  signal?: AbortSignal;
  maximumBytes?: number;
};
const MAX_IN_FLIGHT = 200;
const MAX_REQUESTS = 4096;
const REQUEST_TIMEOUT_MS = 60_000;
const CHANNEL_TIMEOUT_MS = 300_000;
const SMALL_ASSET_LIMIT = 32 * 1024 * 1024;
const LARGE_ASSET_LIMIT = 128 * 1024 * 1024;
const abortReason = (signal: AbortSignal): unknown => signal.reason ?? new DOMException('Aborted', 'AbortError');
const safeRange = (range: string): boolean => {
  if (range.length > 128) return false;
  const match = /^bytes=(\d*)-(\d*)$/u.exec(range);
  return (
    !!match &&
    !!(match[1] || match[2]) &&
    [match[1], match[2]].every((part) => !part || Number.isSafeInteger(Number(part)))
  );
};
const HEADER_NAMES = [
  'content-length',
  'content-range',
  'accept-ranges',
  'retry-after',
  'x-ogm-asset-content-type',
  'x-ogm-transformed-integrity',
] as const;

// Only metadata delivered by the authenticated parent port is associated with a response body.
const transformedIntegrity = new WeakMap<ArrayBuffer, string>();
const setTransformedIntegrity = Function.prototype.call.bind(WeakMap.prototype.set) as (
  map: WeakMap<ArrayBuffer, string>,
  bytes: ArrayBuffer,
  value: string,
) => void;
const getTransformedIntegrity = Function.prototype.call.bind(WeakMap.prototype.get) as (
  map: WeakMap<ArrayBuffer, string>,
  bytes: ArrayBuffer,
) => string | undefined;
export const transformedIntegrityFor = (bytes: ArrayBuffer): string | undefined =>
  getTransformedIntegrity(transformedIntegrity, bytes);

export class AssetResponseError extends Error {
  constructor(
    readonly status: number,
    readonly retryAfter?: string,
  ) {
    super('Asset unavailable');
  }
}

/** Read bytes over the port given to one opaque game frame. */
export function createAssetClient(port: MessagePort): {
  read(path: string, maximumBytes?: number, signal?: AbortSignal): Promise<ArrayBuffer>;
  request(path: string, options: AssetRequestOptions): Promise<AssetResult>;
  close(): void;
} {
  // The game shares this realm. Capture methods before it can replace the port prototype.
  const postMessage = port.postMessage.bind(port);
  const closePort = port.close.bind(port);
  const startPort = port.start.bind(port);
  const dataGetter = Object.getOwnPropertyDescriptor(MessageEvent.prototype, 'data')?.get;
  if (!dataGetter) throw new Error('MessageEvent data getter unavailable');
  const readEventData = Function.prototype.call.bind(dataGetter) as (event: MessageEvent<unknown>) => unknown;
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
    closePort();
    for (const request of pending.values()) {
      clearTimeout(request.timer);
      request.detach?.();
      if (!request.canceled) fail(request);
    }
    for (const request of queue) {
      request.detach?.();
      if (!request.canceled) fail(request);
    }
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
        postMessage({
          id: request.id,
          path: request.path,
          limit: request.limit,
          method: request.method,
          ...(request.range ? { range: request.range } : {}),
        });
      } catch {
        close();
        return;
      }
    }
    if (!watchdog && pending.size) watch();
  };
  port.onmessage = (event: MessageEvent<unknown>) => {
    if (closed) return;
    const data = readEventData(event) as {
      type?: unknown;
      id?: unknown;
      status?: unknown;
      body?: unknown;
      nonce?: unknown;
      retryAfter?: unknown;
      headers?: unknown;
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
    if (!request.canceled && data.status === 413 && request.limit < request.maximum) {
      request.limit = request.maximum;
      queue.unshift(request);
      watch();
      pump();
      return;
    }
    request.detach?.();
    const headers: Record<string, string> = {};
    if (data.headers && typeof data.headers === 'object') {
      for (const name of HEADER_NAMES) {
        const value = Reflect.get(data.headers, name);
        if (name === 'x-ogm-transformed-integrity' && value !== undefined) {
          headers[name] = typeof value === 'string' && value.length <= 320 && value ? value : 'invalid';
        } else if (typeof value === 'string' && value.length <= 128) headers[name] = value;
      }
    }
    if (typeof data.retryAfter === 'string' && !headers['retry-after']) headers['retry-after'] = data.retryAfter;
    if (
      (data.status === 200 || data.status === 206) &&
      typeof data.nonce === 'string' &&
      Object.prototype.toString.call(data.body) === '[object ArrayBuffer]'
    ) {
      try {
        const proof = headers['x-ogm-transformed-integrity'] ?? 'invalid';
        setTransformedIntegrity(transformedIntegrity, data.body as ArrayBuffer, proof);
        postMessage({ ack: data.id, nonce: data.nonce });
      } catch {
        if (!request.canceled) request.reject(new Error('Asset channel closed'));
        close();
        return;
      }
      if (!request.canceled) request.resolve({ status: data.status, headers, body: data.body as ArrayBuffer });
    } else if (request.canceled) {
      // A canceled request remains in the map until the broker settles it. A response already in transit is acknowledged above.
    } else if (request.method === 'HEAD' && data.status === 200) {
      request.resolve({ status: 200, headers, body: new ArrayBuffer(0) });
    } else if (
      typeof data.status === 'number' &&
      Number.isInteger(data.status) &&
      data.status >= 400 &&
      data.status <= 599
    )
      request.resolve({ status: data.status, headers, body: new ArrayBuffer(0) });
    else request.reject(new Error('Asset unavailable'));
    watch();
    pump();
  };
  startPort();
  const enqueue = (path: string, maximumBytes: number, options: AssetRequestOptions): Promise<AssetResult> => {
    const { method, range, signal } = options;
    if (closed) return Promise.reject(new Error('Asset channel closed'));
    if (signal?.aborted) return Promise.reject(abortReason(signal));
    if (method !== 'GET' && method !== 'HEAD') return Promise.reject(new Error('Invalid method'));
    if (range !== undefined && (method !== 'GET' || !safeRange(range)))
      return Promise.reject(new Error('Invalid range'));
    if (!Number.isSafeInteger(maximumBytes) || maximumBytes < 1 || maximumBytes > LARGE_ASSET_LIMIT)
      return Promise.reject(new Error('Invalid asset size limit'));
    if (pending.size + queue.length >= MAX_REQUESTS) return Promise.reject(new Error('Too many asset requests'));
    const id = String(sequence++);
    return new Promise<AssetResult>((resolve, reject) => {
      const request: Pending = {
        id,
        path,
        resolve,
        reject,
        limit: Math.min(SMALL_ASSET_LIMIT, maximumBytes),
        maximum: maximumBytes,
        method,
        ...(range ? { range } : {}),
      };
      if (signal) {
        const abort = () => {
          if (request.canceled) return;
          request.canceled = true;
          request.detach?.();
          reject(abortReason(signal));
          const index = queue.indexOf(request);
          if (index >= 0) {
            queue.splice(index, 1);
            watch();
            pump();
          } else if (pending.has(id)) {
            try {
              postMessage({ cancel: id });
            } catch {
              close();
            }
          }
        };
        signal.addEventListener('abort', abort, { once: true });
        request.detach = () => signal.removeEventListener('abort', abort);
      }
      queue.push(request);
      pump();
    });
  };
  return {
    async read(path, maximumBytes = LARGE_ASSET_LIMIT, signal) {
      const result = await enqueue(path, maximumBytes, { method: 'GET', ...(signal ? { signal } : {}) });
      if (result.status !== 200) throw new AssetResponseError(result.status, result.headers['retry-after']);
      return result.body;
    },
    request(path, options) {
      return enqueue(path, options.maximumBytes ?? LARGE_ASSET_LIMIT, options);
    },
    close,
  };
}
