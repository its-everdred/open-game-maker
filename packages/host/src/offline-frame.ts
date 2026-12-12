export const OFFLINE_CONTENT_ORIGIN = 'https://ogm-offline.invalid';

export type OfflineFiles = Record<string, { contentType: string; base64: string }>;

/** Serves only files in the archive. A miss never falls through to the browser's network transport. */
export function installOfflineResources(files: OfflineFiles): void {
  const base = new URL(document.baseURI);
  window.fetch = async (input, init) => {
    const request = input instanceof Request ? input : undefined;
    const url = new URL(request?.url ?? String(input), base);
    const method = (init?.method ?? request?.method ?? 'GET').toUpperCase();
    const signal = init?.signal ?? request?.signal;
    signal?.throwIfAborted();
    if (url.origin !== OFFLINE_CONTENT_ORIGIN || (method !== 'GET' && method !== 'HEAD')) {
      throw new TypeError(`Offline export cannot load ${url.href}`);
    }
    const file = Object.hasOwn(files, url.pathname) ? files[url.pathname] : undefined;
    if (!file) return new Response(null, { status: 404, statusText: 'File is not in this export' });
    const bytes = method === 'HEAD' ? null : Uint8Array.from(atob(file.base64), (byte) => byte.charCodeAt(0));
    return new Response(bytes, { headers: { 'Content-Type': file.contentType } });
  };
}
