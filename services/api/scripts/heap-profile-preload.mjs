import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { writeHeapSnapshot } from 'node:v8';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { Session } from 'node:inspector';
import net from 'node:net';
import { isMainThread } from 'node:worker_threads';

if (isMainThread) {
  // The API runs in an unshared network namespace. Bridge only the replay's
  // explicitly named endpoints over private Unix sockets in the scratch directory.
  const replay = JSON.parse(readFileSync('replay-config.json', 'utf8'));
  const socketPaths = new Map(Object.entries(replay.sockets));
  const connect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function (...args) {
    const target = Array.isArray(args[0]) ? args[0][0] : args[0];
    const host = typeof target === 'object' && target !== null ? (target.host ?? target.hostname) : args[1];
    const port = typeof target === 'object' && target !== null ? target.port : target;
    const path = socketPaths.get(String(port));
    if (
      !path ||
      typeof target === 'string' ||
      target?.path ||
      (host && !['127.0.0.1', '::1', 'localhost'].includes(host))
    ) {
      throw new Error('Heap replay only permits its own loopback endpoints');
    }
    const callback = args.find((arg) => typeof arg === 'function') ?? (Array.isArray(args[0]) ? args[0][1] : undefined);
    return connect.call(this, { path }, callback);
  };
  const listen = net.Server.prototype.listen;
  net.Server.prototype.listen = function (...args) {
    const target = args[0];
    const port = typeof target === 'object' && target !== null ? target.port : target;
    const path = socketPaths.get(String(port));
    if (!path) throw new Error('Heap replay only permits its own servers');
    const callback = args.find((arg) => typeof arg === 'function');
    return listen.call(this, { path }, callback);
  };
  // The production catalogue is loaded asynchronously at startup. A 401 from the
  // public endpoint only establishes that HTTP is listening, not that it is warm.
  if (replay.root)
    void (async () => {
      const module = await import(pathToFileURL(join(replay.root, 'services/api/dist/catalog/production.js')));
      while (!(await module.productionCatalog())) await new Promise((done) => setTimeout(done, 1000));
      writeFileSync(join(replay.output, 'catalog-ready'), '', { mode: 0o600 });
    })();
  if (replay.output) {
    const inspector = new Session();
    inspector.connect();
    let count = 0;
    let capturing = false;
    const control = net.createServer((socket) => {
      if (capturing) {
        socket.destroy();
        return;
      }
      capturing = true;
      inspector.post('HeapProfiler.collectGarbage', (error) => {
        try {
          if (error) throw error;
          const heapUsed = process.memoryUsage().heapUsed;
          const number = ++count;
          const path = writeHeapSnapshot(`${replay.output}/heap-${number}.heapsnapshot`);
          appendFileSync(`${replay.output}/measurements.jsonl`, `${JSON.stringify({ number, heapUsed, path })}\n`);
          socket.end('ok');
        } catch (error) {
          console.error('Snapshot capture failed:', error?.code ?? error?.name ?? 'unknown');
          socket.destroy();
        } finally {
          capturing = false;
        }
      });
    });
    listen.call(control, { path: 'snapshot.sock' });
  }
}
