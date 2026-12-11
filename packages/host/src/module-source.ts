const MAX_MODULE_BYTES = 16 * 1024 * 1024;

type ModuleType = 'js' | 'json' | 'css' | 'wasm';
type Reader = { read(path: string, maximumBytes?: number): Promise<ArrayBuffer> };

async function verifyIntegrity(bytes: ArrayBuffer, integrity: string): Promise<void> {
  if (!integrity) return;
  const matches = [
    ...integrity.matchAll(/(?:^|\s)(sha256|sha384|sha512)-([A-Za-z0-9+/]+={0,2})(?:\?[^\s]+)?(?=\s|$)/gu),
  ];
  if (!matches.length) throw new Error('Unsupported module integrity');
  const strongest = matches.some((match) => match[1] === 'sha512')
    ? 'sha512'
    : matches.some((match) => match[1] === 'sha384')
      ? 'sha384'
      : 'sha256';
  const digest = new Uint8Array(await crypto.subtle.digest(strongest.toUpperCase().replace('SHA', 'SHA-'), bytes));
  const encoded = btoa(Array.from(digest, (byte) => String.fromCharCode(byte)).join(''));
  if (!matches.some((match) => match[1] === strongest && match[2] === encoded))
    throw new Error('Module integrity mismatch');
}

/** Restrict the module shim's resolution and source hooks to one authorized build. */
export function createModuleHooks(
  rootUrl: string,
  client: Reader,
): {
  resolve(id: string, parent: string, defaultResolve: (id: string, parent: string) => string): string;
  source(
    url: string,
    options: RequestInit,
  ): Promise<{ url: string; type: ModuleType; source: string | WebAssembly.Module }>;
} {
  const root = new URL(rootUrl);
  if (
    !['https:', 'http:'].includes(root.protocol) ||
    !root.pathname.endsWith('/') ||
    root.search ||
    root.hash ||
    root.username ||
    root.password
  )
    throw new TypeError('invalid module root');
  const checked = (value: string) => {
    const url = new URL(value);
    if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname) || url.username || url.password)
      throw new TypeError('module outside selected build');
    const parts = url.pathname.slice(root.pathname.length).split('/').map(decodeURIComponent);
    if (parts.some((part) => !part || part === '.' || part === '..' || /[/\\]/u.test(part) || part.includes('\0')))
      throw new TypeError('invalid module path');
    return url;
  };
  return {
    resolve(id, parent, defaultResolve) {
      return checked(defaultResolve(id, parent)).href;
    },
    async source(value, options) {
      const url = checked(value);
      const bytes = await client.read(url.pathname.slice(root.pathname.length), MAX_MODULE_BYTES);
      await verifyIntegrity(bytes, options.integrity ?? '');
      const type: ModuleType = /\.json$/iu.test(url.pathname)
        ? 'json'
        : /\.css$/iu.test(url.pathname)
          ? 'css'
          : /\.wasm$/iu.test(url.pathname)
            ? 'wasm'
            : 'js';
      const source =
        type === 'wasm' ? await WebAssembly.compile(bytes) : new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      return { url: url.href, type, source };
    },
  };
}
