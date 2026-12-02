import { createServer, type Server } from 'node:http';
import { afterAll, expect, it } from 'vitest';
import { measurePhonePerformance } from '../../../ops/bin/qa-phone-performance-browser.ts';

let server: Server | undefined;
afterAll(() => server?.close());

it('measures a cold and warm shell and game through a real browser bridge', async () => {
  const requests: string[] = [];
  server = createServer((req, res) => {
    requests.push(`${req.method} ${req.url ?? ''}`);
    if (req.url === '/asset.js') {
      res.setHeader('content-type', 'text/javascript');
      res.setHeader('cache-control', 'public, max-age=3600');
      res.end('window.assetLoaded = true');
      return;
    }
    res.setHeader('content-type', 'text/html');
    res.end(
      req.url === '/all'
        ? '<script src="/asset.js"></script><div data-game-id="blobs"><button>Blobs</button></div>'
        : req.url === '/g/blobs'
          ? `<script src="/asset.js"></script><div class="game-frame"><iframe src="/frame"></iframe></div><script>
          fetch('/api/v1/games/blobs/saves', {method:'POST'}).catch(() => {});
          const channel = new MessageChannel();
          channel.port1.onmessage = () => {};
          setTimeout(() => channel.port2.postMessage({t:'load.frame'}), 100);
        </script>`
          : `<canvas width="100" height="100"></canvas><button id="step">Play</button><script>
          const names = ['Endless', 'Blobs', 'Play', 'Play', 'Playing']; let n = 0;
          document.querySelector('#step').onclick = (event) => { event.target.textContent = names[n++]; };
        </script>`,
    );
  });
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('missing fixture address');
  const measured = await measurePhonePerformance(`http://127.0.0.1:${address.port}`, 'blobs', {
    name: 'qa',
    value: 'fixture',
  });
  expect(requests.filter((path) => path === 'GET /all')).toHaveLength(2);
  expect(requests.filter((path) => path === 'GET /g/blobs')).toHaveLength(2);
  expect(requests.filter((path) => path === 'GET /asset.js')).toHaveLength(2);
  expect(requests).not.toContain('POST /api/v1/games/blobs/saves');
  for (const surface of [measured.shell, measured.blobs]) {
    expect(surface.coldMs).toBeGreaterThan(0);
    expect(surface.warmMs).toBeGreaterThan(0);
    expect(surface.frameP95Ms).toBeGreaterThan(0);
  }
}, 120_000);
