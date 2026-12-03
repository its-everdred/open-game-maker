/** Keep the last successful value available while one refresh is in flight. */
export function staleCache<T>(build: () => Promise<T>, ttlMs: number) {
  let cached: { value: T; at: number } | undefined;
  let pending: Promise<T> | undefined;

  const refresh = (): Promise<T> => {
    if (!pending) {
      pending = Promise.resolve()
        .then(build)
        .then((value) => {
          cached = { value, at: Date.now() };
          return value;
        })
        .finally(() => {
          pending = undefined;
        });
    }
    return pending;
  };

  return {
    warm: () => refresh(),
    isStale: () => !!cached && Date.now() - cached.at > ttlMs,
    get: (): Promise<T> => {
      if (!cached) return refresh();
      if (Date.now() - cached.at > ttlMs) void refresh().catch(() => {});
      return Promise.resolve(cached.value);
    },
  };
}
