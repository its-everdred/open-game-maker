export type CatalogCursor = { ordinary: number; atlas: number; next: 'ordinary' | 'atlas' };

export function decodeCatalogCursor(value: string): CatalogCursor | undefined {
  if (!/^[A-Za-z0-9_-]{1,256}$/.test(value)) return;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    if (!Array.isArray(parsed) || parsed.length !== 4 || parsed[0] !== 1) return;
    const [, ordinary, atlas, next] = parsed;
    if (!Number.isSafeInteger(ordinary) || ordinary < 0 || ordinary > 100_000_000) return;
    if (!Number.isSafeInteger(atlas) || atlas < -1 || atlas > 100_000_000) return;
    if (next !== 'ordinary' && next !== 'atlas') return;
    return { ordinary, atlas, next };
  } catch {
    return;
  }
}

export function encodeCatalogCursor(cursor: CatalogCursor): string {
  return Buffer.from(JSON.stringify([1, cursor.ordinary, cursor.atlas, cursor.next])).toString('base64url');
}
