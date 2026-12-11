type Batch = {
  baseUrl: string;
  token: string;
  entries: Map<string, ((value: boolean) => void)[]>;
  timer: ReturnType<typeof setTimeout>;
};

const batches = new Map<string, Batch>();

async function flush(key: string, batch: Batch): Promise<void> {
  if (batches.get(key) !== batch) return;
  batches.delete(key);
  clearTimeout(batch.timer);
  let confirmed = new Set<string>();
  try {
    const response = await fetch(new URL('/internal/catalogue/blocked', batch.baseUrl), {
      method: 'POST',
      headers: { authorization: `Bearer ${batch.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ digests: [...batch.entries.keys()] }),
      signal: AbortSignal.timeout(2_000),
    });
    if (response.ok) {
      const body: unknown = await response.json();
      if (typeof body === 'object' && body !== null && 'blocked' in body && Array.isArray(body.blocked))
        confirmed = new Set(body.blocked.filter((value): value is string => typeof value === 'string'));
    }
  } catch {
    // A missing or unavailable commit service leaves restricted previews unmodified.
  }
  for (const [digest, callbacks] of batch.entries) for (const resolve of callbacks) resolve(confirmed.has(digest));
}

/** Confirm every restricted digest against the active commit service, batching a burst of visible tiles. */
export function verifyPrivateTile(baseUrl: string, token: string, digest: string): Promise<boolean> {
  if (!/^[a-f0-9]{64}$/.test(digest)) return Promise.resolve(false);
  return new Promise((resolve) => {
    const key = `${baseUrl}\0${token}`;
    let batch = batches.get(key);
    if (!batch) {
      const next: Batch = { baseUrl, token, entries: new Map(), timer: setTimeout(() => void flush(key, next), 5) };
      batches.set(key, next);
      batch = next;
    }
    const callbacks = batch.entries.get(digest) ?? [];
    callbacks.push(resolve);
    batch.entries.set(digest, callbacks);
    if (batch.entries.size >= 100) void flush(key, batch);
  });
}
