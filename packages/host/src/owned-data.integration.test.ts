import { Blob as NodeBlob } from 'node:buffer';
import { MessageChannel as NodeMessageChannel } from 'node:worker_threads';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { handoffOwnedData, type OwnedDataBinding } from './owned-data.js';

// Test the document-bound transport itself, without loading a game or a browser renderer. Dynamic test-only imports
// keep each package's TypeScript project scoped to its own src/ tree.
const bridgeSource: string = new URL('../../iframe-bridge/src/port.ts', import.meta.url).pathname;
const sdkSource: string = new URL('../../sdk/src/owned-data/receive.ts', import.meta.url).pathname;
const { attachPort } = (await import(bridgeSource)) as typeof import('@ogm/iframe-bridge') & {
  attachPort: (
    port: MessagePort,
    options: object,
  ) => {
    sendOwnedDataPort(port: MessagePort): void;
    close(): void;
  };
};
const { receiveOwnedDataPort } = (await import(sdkSource)) as {
  receiveOwnedDataPort: (
    port: MessagePort,
    options: { packId: string; maxBytes: number },
  ) => Promise<{ packId: string; files: { path: string; blob: Blob }[] }>;
};

const binding: OwnedDataBinding = { accountId: 'a', sessionEpoch: 'session-1', gameId: 'g', buildId: 'b', packId: 'p' };

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe('owned data document-bound transport', () => {
  it('delivers an approved local Blob through the real bridge to the SDK receiver', async () => {
    vi.stubGlobal('Blob', NodeBlob);
    vi.stubGlobal('MessageChannel', NodeMessageChannel);
    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.src = 'https://games.example.test/d/g/b/grant/index.html';
    document.body.append(iframe);
    const control = new NodeMessageChannel();
    let receive!: Promise<{ packId: string; files: { path: string; blob: Blob }[] }>;
    const game = attachPort(control.port2 as unknown as MessagePort, {
      validate: () => null,
      onMessage: vi.fn(),
      onOwnedDataPort: (port: MessagePort) => {
        receive = receiveOwnedDataPort(port, { packId: binding.packId, maxBytes: 100 });
      },
    });
    const host = attachPort(control.port1 as unknown as MessagePort, { validate: () => null, onMessage: vi.fn() });
    const onAuthorize = vi.fn(
      (actual: OwnedDataBinding) =>
        actual.accountId === 'a' && actual.gameId === 'g' && actual.buildId === 'b' && actual.packId === 'p',
    );
    try {
      await handoffOwnedData({
        iframe,
        binding,
        current: () => ({ ...binding }),
        initialDocumentLoaded: () => true,
        authorize: onAuthorize,
        load: async () => [{ path: 'Data/marker.dat', blob: new Blob(['synthetic']) }],
        openPort: (port) => host.sendOwnedDataPort(port),
        maxBytes: 100,
      });
      const pack = await receive;
      expect(pack.packId).toBe('p');
      expect(pack.files[0]?.path).toBe('Data/marker.dat');
      expect(await pack.files[0]?.blob.text()).toBe('synthetic');
      expect(onAuthorize).toHaveBeenCalled();
    } finally {
      host.close();
      game.close();
    }
  });

  it('does not open a port when the same user starts a new session while storage is loading', async () => {
    vi.stubGlobal('MessageChannel', NodeMessageChannel);
    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.src = 'https://games.example.test/d/g/b/grant/index.html';
    document.body.append(iframe);
    const control = new NodeMessageChannel();
    const onOwnedDataPort = vi.fn();
    const game = attachPort(control.port2 as unknown as MessagePort, {
      validate: () => null,
      onMessage: vi.fn(),
      onOwnedDataPort,
    });
    const host = attachPort(control.port1 as unknown as MessagePort, { validate: () => null, onMessage: vi.fn() });
    let active = { ...binding };
    let finishRead!: (files: { path: string; blob: Blob }[]) => void;
    try {
      const promise = handoffOwnedData({
        iframe,
        binding,
        current: () => active,
        initialDocumentLoaded: () => true,
        authorize: () => true,
        load: () => new Promise((resolve) => (finishRead = resolve)),
        openPort: (port) => host.sendOwnedDataPort(port),
        maxBytes: 100,
      });
      active = { ...binding, sessionEpoch: 'session-2' };
      finishRead([{ path: 'Data/marker.dat', blob: new Blob(['synthetic']) }]);
      await expect(promise).rejects.toThrow('not authorized');
      expect(onOwnedDataPort).not.toHaveBeenCalled();
    } finally {
      host.close();
      game.close();
    }
  });
});
