import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium, webkit } from '@playwright/test';
import { createApp as createGamesHost } from '../../../services/games-host/src/server.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const preview = process.argv.includes('--preview');
const live = process.argv.includes('--live');
const buildId = live
  ? '12345678-1234-1234-1234-123456789abc'
  : preview
    ? 'preview-12345678-1234-1234-1234-123456789abc'
    : 'build';
const parentScript = (
  await build({
    stdin: {
      resolveDir: root,
      loader: 'js',
      contents: process.argv.includes('--frame')
        ? `import { createGameFrame } from './src/frame.ts';
const game=createGameFrame({container:document.body,gamesOrigin:window.gameOrigin,appOrigin:location.origin,gameId:'game',buildId:${JSON.stringify(buildId)},${live ? `live:true,liveTicket:'123',liveVersion:${JSON.stringify(buildId)},` : preview ? "preview:true,previewTicket:'123'," : ''}authenticatedAssets:true,build:'draft',mode:'play',playerIndex:0,capabilities:[],role:()=>'owner',params:{seed:'42'},onError:error=>{window.probeResult={kind:'host-error',message:error.message}}});
const frame=game.iframe;
window.addEventListener('message', event => {
  if(event.source!==frame.contentWindow || event.origin!=='null') return;
  if(event.data?.type==='ogm.asset.classics-ready') { window.probeHandshake=true; return; }
  window.probeResult=event.data;
});`
        : `import { navigateAssetFrame } from './src/asset-navigate.ts';
const frame=document.createElement('iframe'); frame.sandbox='allow-scripts';
const binding=navigateAssetFrame(frame,{gamesOrigin:window.gameOrigin,gameId:'game',buildId:${JSON.stringify(buildId)},${live ? "liveTicket:'123'," : preview ? "previewTicket:'123'," : ''}params:new URLSearchParams({seed:'42'})});
binding.connected.then(connected => {window.probeHandshake=connected;});
window.addEventListener('message', event => {
  if(event.source!==frame.contentWindow || event.origin!=='null') return;
  if(event.data?.type==='ogm.asset.classics-ready') {
    frame.contentWindow.postMessage({type:'ogm.asset.classics-ack',challenge:event.data.challenge},'*'); return;
  }
  window.probeResult=event.data;
});
document.body.append(frame);`,
    },
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
  })
).outputFiles[0]!.text;
const runtimeScript = (
  await build({
    entryPoints: [new URL('../src/frame-runtime.ts', import.meta.url).pathname],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'OGMFrameRuntime',
    platform: 'browser',
  })
).outputFiles[0]!.text;
let appOrigin = '';
let gameOrigin = '';
let path = '';
let method = '';
let proof = '';
let gamesHost: ReturnType<typeof createGamesHost>;
const app = createServer((request, response) => {
  if (request.url === '/parent.js')
    return response.writeHead(200, { 'content-type': 'text/javascript' }).end(parentScript);
  const requestPath = new URL(request.url ?? '/', appOrigin || 'http://127.0.0.1').pathname;
  const assetPrefix = live
    ? `/api/v1/artifacts/live-bytes/game/123/${buildId}/`
    : preview
      ? `/api/v1/artifacts/preview-bytes/game/123/${buildId}/`
      : `/api/v1/artifacts/bytes/game/${buildId}/`;
  if (requestPath.startsWith(assetPrefix)) {
    if (!request.headers.cookie?.includes('session=ok') || request.headers['x-ogm-artifact-request'] !== '1')
      return response.writeHead(404).end();
    const files: Record<string, string> = {
      'index.html':
        '<!doctype html><html><head><title>Synthetic</title><link rel="modulepreload" href="./dep.js"><link rel="stylesheet" href="./style.css"></head><body><img id="art" src="./pixel.svg"><script src="./classic.js"></script><script type="module" src="./entry.js"></script></body></html>',
      'classic.js':
        "window.syntheticOrder=['classic']; window.logicalClassicSrc=document.currentScript.src; window.dynamicOrder=[]; const dataGetter=Object.getOwnPropertyDescriptor(MessageEvent.prototype,'data').get; Object.defineProperty(MessageEvent.prototype,'data',{configurable:true,get(){if(this.currentTarget instanceof MessagePort) window.portLeaked=true; return dataGetter.call(this);}}); document.addEventListener('DOMContentLoaded',()=>window.syntheticOrder.push('dom')); addEventListener('load',()=>window.syntheticOrder.push('load'));",
      'entry.js': `import {value} from './dep.js'; window.syntheticOrder.push('module'); const data=await (await fetch('./asset.json')).json(); const image=new Image(); const loaded=new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject}); image.src='./pixel.svg'; await Promise.all([loaded,image.decode()]); const dynamicImage=image.src.endsWith('/frame-bootstrap/game/${buildId}/pixel.svg'); const dynamicScript=await new Promise((resolve,reject)=>{const script=document.createElement('script');script.onload=()=>resolve(window.dynamicScriptLoaded);script.onerror=reject;script.src=new URL('./dynamic.js',window.logicalClassicSrc).href;document.body.append(script)}); await Promise.all(['ordered-a.js','ordered-b.js'].map(name=>new Promise((resolve,reject)=>{const script=document.createElement('script');script.async=false;script.onload=resolve;script.onerror=reject;script.src=new URL(name,window.logicalClassicSrc).href;document.body.append(script)}))); const dynamicOrder=window.dynamicOrder; let direct='allowed'; try { await fetch(${JSON.stringify(`${appOrigin}/api/v1/artifacts/bytes/game/build/asset.json`)}); } catch { direct='blocked'; } const runtimeExposed=typeof window.OGMFrameRuntime!=='undefined'; const portLeaked=!!window.portLeaked; const resources=document.querySelector('#art').src.startsWith('blob:') && document.querySelector('link[rel=stylesheet]').href.startsWith('blob:'); addEventListener('load',()=>parent.postMessage({kind:'synthetic-ready',order:window.syntheticOrder,value,data,direct,runtimeExposed,portLeaked,resources,dynamicImage,dynamicScript,dynamicOrder},'*')); addEventListener('message',async event => { if(event.source!==parent || event.data?.kind!=='after-signout') return; const result=await fetch('./after.json'); parent.postMessage({kind:'synthetic-revoked',status:result.status},'*'); });`,
      'dep.js': 'export const value=42;',
      'dynamic.js': 'window.dynamicScriptLoaded=true;',
      'ordered-a.js': "window.dynamicOrder.push('a');",
      'ordered-b.js': "window.dynamicOrder.push('b');",
      'asset.json': '{"score":43}',
      'style.css': 'body{background-image:url("./pixel.svg")}',
      'pixel.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>',
    };
    const content = files[requestPath.slice(assetPrefix.length)];
    const type = requestPath.endsWith('.css')
      ? 'text/css'
      : requestPath.endsWith('.svg')
        ? 'image/svg+xml'
        : 'application/octet-stream';
    if (content === undefined) return response.writeHead(404).end();
    const send = () =>
      response
        .writeHead(200, { 'content-type': 'application/octet-stream', 'x-ogm-asset-content-type': type })
        .end(content);
    if (requestPath.endsWith('/ordered-a.js')) setTimeout(send, 150);
    else send();
    return;
  }
  response.writeHead(200, { 'content-type': 'text/html', 'set-cookie': 'session=ok; Path=/; SameSite=Lax' });
  response.end(
    `<!doctype html><body><script>window.gameOrigin=${JSON.stringify(gameOrigin)}</script><script src="/parent.js"></script>`,
  );
});
const games = createServer((request, response) => {
  path = request.url ?? '';
  method = request.method ?? '';
  let body = '';
  request.on('data', (chunk: Buffer) => (body += chunk.toString()));
  request.on('end', () => {
    proof = new URLSearchParams(body).get('proof') ?? '';
    const headers = new Headers();
    for (const [key, value] of Object.entries(request.headers)) {
      if (typeof value === 'string') headers.set(key, value);
    }
    void gamesHost.request(new Request(gameOrigin + path, { method, headers, body })).then(async (result) => {
      result.headers.forEach((value, key) => response.setHeader(key, value));
      response.statusCode = result.status;
      response.end(await result.text());
    });
  });
});
async function listen(server: typeof app): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return (server.address() as { port: number }).port;
}
try {
  gameOrigin = `http://localhost:${await listen(games)}`;
  appOrigin = `http://127.0.0.1:${await listen(app)}`;
  gamesHost = createGamesHost({
    appOrigin,
    root: '/unused',
    workerScript: '/unused',
    version: 'test',
    frameRuntimeSource: runtimeScript,
  });
  const engine = process.argv.includes('--webkit') ? webkit : chromium;
  const browser = await engine.launch({ headless: true, ...(engine === chromium ? { args: ['--disable-gpu'] } : {}) });
  try {
    const page = await browser.newPage();
    page.on('console', (message) => process.stderr.write(`browser ${message.type()}: ${message.text()}\n`));
    page.on('pageerror', (error) => process.stderr.write(`browser error: ${error.message}\n`));
    await page.goto(appOrigin);
    await page
      .waitForFunction(() => (window as unknown as { probeResult?: unknown }).probeResult, null, {
        timeout: 10_000,
      })
      .catch((error: unknown) => {
        throw new Error(
          `Frame probe failed: method=${method}, path=${path}, proof received=${!!proof}; ${String(error)}`,
        );
      });
    const result = await page.evaluate(() => (window as unknown as { probeResult: unknown }).probeResult);
    if (
      JSON.stringify(result) !==
      JSON.stringify({
        kind: 'synthetic-ready',
        order: ['classic', 'module', 'dom', 'load'],
        value: 42,
        data: { score: 43 },
        direct: 'blocked',
        runtimeExposed: false,
        portLeaked: false,
        resources: true,
        dynamicImage: true,
        dynamicScript: true,
        dynamicOrder: ['a', 'b'],
      })
    )
      throw new Error(JSON.stringify(result));
    if (!(await page.evaluate(() => (window as unknown as { probeHandshake?: boolean }).probeHandshake)))
      throw new Error('Handshake did not complete');
    const location = new URL(path, gameOrigin);
    if (
      method !== 'POST' ||
      location.pathname !== `/frame-bootstrap/game/${buildId}/index.html` ||
      location.searchParams.get('seed') !== '42' ||
      path.includes(proof)
    )
      throw new Error('Proof appeared in URL');
    await page.context().clearCookies();
    await page.evaluate(() => {
      (window as unknown as { probeResult?: unknown }).probeResult = undefined;
      document.querySelector('iframe')!.contentWindow!.postMessage({ kind: 'after-signout' }, '*');
    });
    await page.waitForFunction(() => (window as unknown as { probeResult?: unknown }).probeResult, null, {
      timeout: 10_000,
    });
    const after = await page.evaluate(() => (window as unknown as { probeResult: unknown }).probeResult);
    if (JSON.stringify(after) !== JSON.stringify({ kind: 'synthetic-revoked', status: 404 }))
      throw new Error(JSON.stringify(after));
    console.log(
      `${engine.name()}: opaque cross-site POST bootstrap loaded a synthetic document through the authenticated channel; ${JSON.stringify(result)}`,
    );
  } finally {
    await browser.close();
  }
} finally {
  app.close();
  games.close();
}
