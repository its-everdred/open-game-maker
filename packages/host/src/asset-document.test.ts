import { expect, it } from 'vitest';
import { prepareAssetDocument } from './asset-document.js';

const root = 'https://games.example.test/r/game/build/';

it('rejects a document with excessive markup before allocating a tree', () => {
  expect(() => prepareAssetDocument('<i></i>'.repeat(10_001), root)).toThrow('too many game document elements');
});

it('extracts scripts in document order with inert, unforgeable position markers', () => {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>body { margin: 0; }</style>
    <!--ogm-script:0--><script src="./observer.js"></script></head><body><canvas id="game"></canvas>
    <script>window.before = true;</script><script type="module" src="./entry.js"></script></body></html>`;
  const result = prepareAssetDocument(html, root);
  expect(result.scripts).toEqual([
    { kind: 'classic', src: `${root}observer.js`, marker: 'ogm-script:0', sourceOffset: expect.any(Number) },
    { kind: 'classic', source: 'window.before = true;', marker: 'ogm-script:1', sourceOffset: expect.any(Number) },
    { kind: 'module', src: `${root}entry.js`, marker: 'ogm-script:2', sourceOffset: expect.any(Number) },
  ]);
  expect(result.markup).not.toMatch(/<script\b/iu);
  expect(result.markup.match(/<!--ogm-script:0-->/gu)).toHaveLength(1);
  expect(result.markup.indexOf('ogm-script:0')).toBeLessThan(result.markup.indexOf('ogm-script:1'));
  expect(result.markup.indexOf('ogm-script:1')).toBeLessThan(result.markup.indexOf('ogm-script:2'));
  expect(result.markup).toContain('<canvas id="game"></canvas>');
});

it.each([
  '<img src="https://other.test/x">',
  '<link rel="stylesheet" href="/leak.css">',
  '<iframe src="/secret"></iframe>',
  '<svg><image href="/secret"></image></svg>',
  '<meta http-equiv="refresh" content="0;url=https://other.test">',
  '<div style="background: url(/secret)"></div>',
  '<style>@import "/secret.css";</style>',
  '<style>div { background: u\\72l(/secret); }</style>',
  '<div onclick="fetch(\'/secret\')"></div>',
  '<script src="https://other.test/x.js"></script>',
  '<script async src="./entry.js"></script>',
  '<script type="importmap">{}</script>',
])('rejects unsupported network or execution behavior: %s', (html) => {
  expect(() => prepareAssetDocument(html, root)).toThrow();
});

it('rejects malformed script attributes and invalid roots', () => {
  expect(() => prepareAssetDocument('<script src="./entry.js">ignored</script>', root)).toThrow();
  expect(() => prepareAssetDocument('<script defer src="./entry.js"></script>', root)).toThrow();
  expect(() => prepareAssetDocument('<script src="../../other.js"></script>', root)).toThrow();
  expect(() => prepareAssetDocument('<p>safe</p>', 'https://games.example.test/g/a')).toThrow();
});

it('retains integrity and anonymous cross-origin metadata for a scoped module', () => {
  const result = prepareAssetDocument(
    '<script type="module" crossorigin src="./assets/app.js" integrity="sha256-test"></script>',
    root,
  );
  expect(result.scripts[0]).toMatchObject({
    kind: 'module',
    src: `${root}assets/app.js`,
    crossOrigin: 'anonymous',
    integrity: 'sha256-test',
  });
  expect(() => prepareAssetDocument('<script crossorigin="use-credentials" src="./app.js"></script>', root)).toThrow();
});

it('extracts Vite stylesheet and modulepreload resources without leaving active links', () => {
  const result = prepareAssetDocument(
    '<link rel="stylesheet" href="./assets/game.css" media="screen" integrity="sha256-test"><link rel="modulepreload" crossorigin href="./assets/vendor.js"><script type="module" src="./entry.js"></script>',
    root,
  );
  expect(result.resources).toEqual([
    expect.objectContaining({
      kind: 'stylesheet',
      rel: 'stylesheet',
      src: `${root}assets/game.css`,
      media: 'screen',
      integrity: 'sha256-test',
    }),
    expect.objectContaining({
      kind: 'modulepreload',
      rel: 'modulepreload',
      src: `${root}assets/vendor.js`,
      crossOrigin: 'anonymous',
    }),
  ]);
  expect(result.markup).not.toMatch(/<(?:link|script)\b|\bhref=/iu);
  for (const item of result.resources) expect(result.markup).toContain(`<!--${item.marker}-->`);
  expect(result.scripts).toHaveLength(1);
});

it('removes image and media URL attributes while preserving resource markers and attributes', () => {
  const result = prepareAssetDocument(
    '<img id="cover" src="./cover.png" alt="cover"><video controls src="./trailer.mp4" poster="./poster.webp"><source src="./clip.webm" type="video/webm"></video><audio src="./song.mp3"></audio>',
    root,
  );
  expect(result.resources.map(({ kind, attribute, src }) => ({ kind, attribute, src }))).toEqual([
    { kind: 'image', attribute: 'src', src: `${root}cover.png` },
    { kind: 'media', attribute: 'src', src: `${root}trailer.mp4` },
    { kind: 'poster', attribute: 'poster', src: `${root}poster.webp` },
    { kind: 'media', attribute: 'src', src: `${root}clip.webm` },
    { kind: 'media', attribute: 'src', src: `${root}song.mp3` },
  ]);
  expect(result.markup).not.toMatch(/\b(?:src|poster)\s*=/iu);
  expect(result.markup).toContain('alt="cover"');
  expect(result.resources[1]!.marker).toBe(result.resources[2]!.marker);
  for (const item of result.resources) expect(result.markup).toContain(`data-ogm-resource="${item.marker}"`);
});

it('accepts same-origin shared pack resources without accepting arbitrary paths', () => {
  const name = `${'a'.repeat(64)}.webp`;
  const result = prepareAssetDocument(`<img src="/a/${name}">`, root);
  expect(result.resources[0]?.src).toBe(`https://games.example.test/a/${name}`);
  expect(() => prepareAssetDocument('<img src="/a/not-a-hash.webp">', root)).toThrow('outside selected build');
  expect(() => prepareAssetDocument(`<script src="/a/${name}"></script>`, root)).toThrow('outside selected build');
});

it.each([
  '<img src="./a.png" srcset="./b.png 2x">',
  '<img src="https://other.test/a.png">',
  '<img src="./a.png" data-ogm-resource="ogm-resource:0">',
  '<div data-ogm-resource="ogm-resource:0"></div><img src="./a.png">',
  '<video poster="../../other.png"></video>',
  '<source src="./a.mp4">',
  '<link rel="preload" href="./a.js">',
  '<link rel="stylesheet" href="./a.css" onload="alert(1)">',
  '<link rel="stylesheet" href="./a.css" crossorigin="use-credentials">',
  '<video src="./a.mp4" autoplay onplay="alert(1)"></video>',
])('fails closed on unsupported resource markup: %s', (html) => {
  expect(() => prepareAssetDocument(html, root)).toThrow();
});
