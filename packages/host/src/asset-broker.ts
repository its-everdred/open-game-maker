/** Serve an opaque frame's asset requests using the signed-in app's session. */
const MAX_ACTIVE = 4;
const MAX_PENDING = 256;
const MAX_BYTES = 128 * 1024 * 1024;
const MAX_BUFFERED_BYTES = 256 * 1024 * 1024;
const IDLE_TIMEOUT_MS = 30_000;

type AssetRequest = { id: string; path: string; limit: number };
class AssetTooLarge extends Error {}

function requestPath(path: string): string | null {
  if (path.length > 4096 || path.startsWith('/') || path.includes('#')) return null;
  const [rawPath, query, extra] = path.split('?');
  if (!rawPath || extra !== undefined) return null;
  try {
    const parts = rawPath.split('/').map(decodeURIComponent);
    if (parts.some((part) => !part || part === '.' || part === '..' || /[/\\]/u.test(part) || part.includes('\0')))
      return null;
    const encoded = parts.map(encodeURIComponent).join('/');
    const params = new URLSearchParams(query ?? '');
    if ([...params.keys()].some((key) => key !== 'frameObserver' && key !== 'entryAudio')) return null;
    if (query && encoded !== 'index.html') return null;
    const suffix = params.toString();
    return encoded + (suffix ? `?${suffix}` : '');
  } catch {
    return null;
  }
}

async function boundedBody(
  response: Response,
  reserve: (bytes: number) => void,
  progress: () => void,
  aborted: Promise<never>,
  maxBytes: number,
): Promise<ArrayBuffer> {
  const length = Number(response.headers.get('content-length'));
  if (Number.isFinite(length) && length > maxBytes) {
    void response.body?.cancel().catch(() => undefined);
    throw new AssetTooLarge();
  }
  if (!response.body) return new ArrayBuffer(0);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await Promise.race([reader.read(), aborted]);
      if (done) break;
      progress();
      size += value.byteLength;
      if (size > maxBytes) throw new AssetTooLarge();
      reserve(value.byteLength);
      chunks.push(value.slice());
    }
  } catch (error) {
    void reader.cancel().catch(() => undefined);
    throw error;
  }
  reserve(size);
  const output = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output.buffer;
}

/** A port belongs to one frame and can fetch only the selected build. */
export function serveAssetPort(
  port: MessagePort,
  gameId: string,
  buildId: string,
  limits: { maxAssetBytes?: number; maxBufferedBytes?: number; idleTimeoutMs?: number } = {},
): () => void {
  if (!/^[A-Za-z0-9_-]+$/u.test(gameId) || !/^[A-Za-z0-9_-]+$/u.test(buildId)) throw new TypeError('invalid build');
  const maxAssetBytes = limits.maxAssetBytes ?? MAX_BYTES;
  const maxBufferedBytes = limits.maxBufferedBytes ?? MAX_BUFFERED_BYTES;
  const idleTimeoutMs = limits.idleTimeoutMs ?? IDLE_TIMEOUT_MS;
  if (
    !Number.isSafeInteger(maxAssetBytes) ||
    maxAssetBytes < 1 ||
    maxAssetBytes > MAX_BYTES ||
    !Number.isSafeInteger(maxBufferedBytes) ||
    maxBufferedBytes < 1 ||
    maxBufferedBytes > MAX_BUFFERED_BYTES ||
    !Number.isSafeInteger(idleTimeoutMs) ||
    idleTimeoutMs < 1 ||
    idleTimeoutMs > IDLE_TIMEOUT_MS
  )
    throw new TypeError('invalid asset limits');
  if (maxBufferedBytes < 2 * maxAssetBytes) throw new TypeError('asset buffer limit is too small');
  const prefix = `/api/v1/artifacts/bytes/${gameId}/${buildId}/`;
  const queue: AssetRequest[] = [];
  const ids = new Set<string>();
  const acknowledgements = new Map<string, { nonce: string; resolve: () => void }>();
  const controller = new AbortController();
  let active = 0;
  let admitted = 0;
  let buffered = 0;
  let closed = false;
  const send = (data: object, transfer: Transferable[] = []) => {
    if (closed) return;
    try {
      port.postMessage(data, transfer);
    } catch {
      stop();
    }
  };
  const pump = () => {
    while (!closed && active < MAX_ACTIVE && queue.length && admitted + 2 * queue[0]!.limit <= maxBufferedBytes) {
      const request = queue.shift()!;
      active += 1;
      admitted += 2 * request.limit;
      void (async () => {
        let reserved = 0;
        let waitingAck = false;
        const requestController = new AbortController();
        const stopRequest = () => requestController.abort();
        controller.signal.addEventListener('abort', stopRequest, { once: true });
        let timer: ReturnType<typeof setTimeout> | undefined;
        let lastProgress = Date.now();
        const progress = () => {
          clearTimeout(timer);
          timer = setTimeout(stopRequest, idleTimeoutMs);
          if (Date.now() - lastProgress >= 10_000) {
            lastProgress = Date.now();
            send({ type: 'progress', id: request.id });
          }
        };
        let rejectAbort!: (reason: Error) => void;
        const aborted = new Promise<never>((_resolve, reject) => {
          rejectAbort = reject;
        });
        const onAbort = () => rejectAbort(new Error('Asset request stopped'));
        requestController.signal.addEventListener('abort', onAbort, { once: true });
        send({ type: 'started', id: request.id });
        progress();
        try {
          const response = await Promise.race([
            fetch(prefix + request.path, {
              credentials: 'same-origin',
              headers: { 'x-ogm-artifact-request': '1' },
              signal: requestController.signal,
              redirect: 'error',
            }),
            aborted,
          ]);
          progress();
          if (!response.ok) {
            void response.body?.cancel().catch(() => undefined);
            send({ id: request.id, status: response.status });
            return;
          }
          const body = await boundedBody(
            response,
            (bytes) => {
              if (reserved + bytes > 2 * request.limit || buffered + bytes > maxBufferedBytes)
                throw new Error('asset buffer limit');
              buffered += bytes;
              reserved += bytes;
            },
            progress,
            aborted,
            request.limit,
          );
          const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
            byte.toString(16).padStart(2, '0'),
          ).join('');
          const acknowledged = new Promise<void>((resolve) => acknowledgements.set(request.id, { nonce, resolve }));
          waitingAck = true;
          send({ id: request.id, status: response.status, body, nonce }, [body]);
          progress();
          await Promise.race([acknowledged, aborted]);
        } catch (error) {
          if (waitingAck) stop();
          else send({ id: request.id, status: error instanceof AssetTooLarge ? 413 : 503 });
        } finally {
          clearTimeout(timer);
          requestController.signal.removeEventListener('abort', onAbort);
          controller.signal.removeEventListener('abort', stopRequest);
          buffered -= reserved;
          admitted -= 2 * request.limit;
          acknowledgements.delete(request.id);
          ids.delete(request.id);
          active -= 1;
          pump();
        }
      })();
    }
  };
  port.onmessage = (event: MessageEvent<unknown>) => {
    const data = event.data as (Partial<AssetRequest> & { ack?: unknown; nonce?: unknown }) | null;
    if (data && typeof data.ack === 'string' && typeof data.nonce === 'string') {
      const ack = acknowledgements.get(data.ack);
      if (ack?.nonce === data.nonce) ack.resolve();
      return;
    }
    if (
      !data ||
      typeof data.id !== 'string' ||
      data.id.length === 0 ||
      data.id.length > 64 ||
      typeof data.path !== 'string'
    )
      return;
    const path = requestPath(data.path);
    if (!path || ids.has(data.id)) return send({ id: data.id, status: 400 });
    if (data.limit !== undefined && typeof data.limit !== 'number') return send({ id: data.id, status: 400 });
    const limit = data.limit === undefined ? maxAssetBytes : Math.min(data.limit, maxAssetBytes);
    if (!Number.isSafeInteger(limit) || limit < 1) return send({ id: data.id, status: 400 });
    if (queue.length >= MAX_PENDING) return send({ id: data.id, status: 429 });
    ids.add(data.id);
    queue.push({ id: data.id, path, limit });
    pump();
  };
  port.start();
  const stop = () => {
    if (closed) return;
    try {
      port.postMessage({ type: 'closed' });
    } catch {
      // The frame may already have gone away.
    }
    closed = true;
    controller.abort();
    queue.length = 0;
    ids.clear();
    acknowledgements.clear();
    port.onmessage = null;
    port.close();
  };
  return stop;
}
