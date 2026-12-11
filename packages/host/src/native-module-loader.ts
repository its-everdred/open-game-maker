import { prepareNativeModuleGraph, type ModuleHooks } from './native-module-graph.js';

const MAX_RETAINED_CHARS = 64 * 1024 * 1024;

/** Experimental native-module loader. The frame must explicitly allow nonce import maps and blob modules. */
export function createNativeModuleLoader(options: {
  hooks: ModuleHooks;
  resolve: (id: string, parent: string) => string;
  integrity?: Readonly<Record<string, string>>;
  nonce: string;
}): { load(url: string): Promise<unknown>; dispose(): void } {
  const { hooks, resolve } = options;
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  const importKey = `__ogmImport_${suffix}`;
  const metaKey = `__ogmMeta_${suffix}`;
  const importName = `__ogm_import_${suffix}`;
  const metaName = `__ogm_meta_${suffix}`;
  const helperUrl = `https://ogm-loader.invalid/${suffix}.js`;
  const globals = globalThis as unknown as Record<string, unknown>;
  const existing = new Map<string, string>();
  const metadata = new Map<string, { url: string; resolve(id: string): string }>();
  const disposers: (() => void)[] = [];
  let closed = false;
  let retainedChars = 0;
  let helperBlob: string | undefined;
  let queue: Promise<void> = Promise.resolve();
  const resolveId = (id: string, parent: string) => hooks.resolve(id, parent, resolve);
  const ensure = (url: string): Promise<string> => {
    const task = queue.then(async () => {
      if (closed) throw new Error('module loader closed');
      const known = existing.get(url);
      if (known) return known;
      const graph = await prepareNativeModuleGraph(url, hooks, resolve, options.integrity, {
        importName,
        metaName,
        helperUrl,
        existing,
        remainingChars: MAX_RETAINED_CHARS - retainedChars,
      });
      if (closed) {
        graph.dispose();
        throw new Error('module loader closed');
      }
      try {
        if (!helperBlob) {
          const source = `export const dynamic = (...args) => globalThis[${JSON.stringify(importKey)}](...args);\nexport const meta = (...args) => globalThis[${JSON.stringify(metaKey)}](...args);`;
          helperBlob = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
        }
        if (!existing.has(helperUrl)) graph.imports[helperUrl] = helperBlob;
        const map = document.createElement('script');
        map.type = 'importmap';
        map.nonce = options.nonce;
        map.textContent = JSON.stringify({ imports: graph.imports });
        document.head.append(map);
        for (const [key, value] of Object.entries(graph.imports)) existing.set(key, value);
        retainedChars += graph.retainedChars;
        disposers.push(graph.dispose);
        return graph.entry;
      } catch (error) {
        graph.dispose();
        throw error;
      }
    });
    queue = task.then(
      () => undefined,
      () => undefined,
    );
    return task;
  };
  const load = async (url: string, attributes?: ImportCallOptions): Promise<unknown> => {
    const blob = await ensure(url);
    return import(/* @vite-ignore */ blob, attributes) as Promise<unknown>;
  };
  Object.defineProperty(globals, importKey, {
    configurable: true,
    value: async (parent: string, value: unknown, attributes?: unknown) => {
      // Abstract ToString rejects Symbols, unlike String(Symbol()).
      const id = `${value as string}`;
      return load(resolveId(id, parent), attributes as ImportCallOptions | undefined);
    },
  });
  Object.defineProperty(globals, metaKey, {
    configurable: true,
    value: (url: string) => {
      let meta = metadata.get(url);
      if (!meta) {
        meta = { url, resolve: (id) => resolveId(id, url) };
        metadata.set(url, meta);
      }
      return meta;
    },
  });
  return {
    load: (url) => load(resolveId(url, url)),
    dispose() {
      if (closed) return;
      closed = true;
      delete globals[importKey];
      delete globals[metaKey];
      for (const dispose of disposers) dispose();
      if (helperBlob) URL.revokeObjectURL(helperBlob);
    },
  };
}
