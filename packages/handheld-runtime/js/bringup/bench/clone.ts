/** The fallback used by the research spike until HX-57 supplies the native clone. */
export function installSpikeClone(): void {
  if (typeof globalThis.structuredClone === 'function') return;
  const clone = (value: unknown, seen: Map<object, unknown>): unknown => {
    if (value === null || typeof value !== 'object') return value;
    if (seen.has(value)) return seen.get(value);
    if (value instanceof Date) return new Date(value.getTime());
    if (ArrayBuffer.isView(value) && !(value instanceof DataView)) {
      return (value as Uint8Array).slice();
    }
    if (value instanceof Map) {
      const copy = new Map<unknown, unknown>();
      seen.set(value, copy);
      for (const [key, item] of value) copy.set(clone(key, seen), clone(item, seen));
      return copy;
    }
    if (value instanceof Set) {
      const copy = new Set<unknown>();
      seen.set(value, copy);
      for (const item of value) copy.add(clone(item, seen));
      return copy;
    }
    const copy: Record<string, unknown> = Array.isArray(value)
      ? (new Array(value.length) as unknown as Record<string, unknown>)
      : {};
    seen.set(value, copy);
    for (const [key, item] of Object.entries(value)) {
      Object.defineProperty(copy, key, {
        value: clone(item, seen),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    return copy;
  };
  globalThis.structuredClone = <T>(value: T): T => clone(value, new Map()) as T;
}
