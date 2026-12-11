import { afterEach, describe, expect, it, vi } from 'vitest';
import { attachPort } from '../src/port.js';
import { closePorts, ports, validate } from './helpers.js';

const opened: MessagePort[] = [];
afterEach(() => closePorts(...opened.splice(0)));

describe('document-bound owned data channel', () => {
  it('transfers the port to the opted-in peer on the existing bridge', async () => {
    const [host, game] = ports();
    const [dataHost, dataGame] = ports();
    opened.push(host, game, dataHost, dataGame);
    const onOwnedDataPort = vi.fn();
    const sender = attachPort(host, { validate, onMessage: vi.fn() });
    attachPort(game, { validate, onMessage: vi.fn(), onOwnedDataPort });
    sender.sendOwnedDataPort(dataGame);
    await vi.waitFor(() => expect(onOwnedDataPort).toHaveBeenCalledTimes(1));
    const received = onOwnedDataPort.mock.calls[0]![0] as MessagePort;
    opened.push(received);
    const onMessage = vi.fn();
    received.onmessage = onMessage;
    received.start();
    dataHost.postMessage({ text: 'synthetic' });
    await vi.waitFor(() =>
      expect(onMessage).toHaveBeenCalledWith(expect.objectContaining({ data: { text: 'synthetic' } })),
    );
    sender.close();
  });

  it('rejects an offer to a peer that has not enabled owned data', async () => {
    const [host, game] = ports();
    const [dataHost, dataGame] = ports();
    opened.push(host, game, dataHost, dataGame);
    const sender = attachPort(host, { validate, onMessage: vi.fn() });
    const receiver = attachPort(game, { validate, onMessage: vi.fn() });
    sender.sendOwnedDataPort(dataGame);
    await vi.waitFor(() => expect(receiver.stats().dropped.invalid).toBe(1));
    sender.close();
    receiver.close();
  });

  it('rejects malformed port offers and cannot send after close', async () => {
    const [host, game] = ports();
    const [dataHost, dataGame] = ports();
    opened.push(host, game, dataHost, dataGame);
    const onOwnedDataPort = vi.fn();
    const receiver = attachPort(game, { validate, onMessage: vi.fn(), onOwnedDataPort });
    host.postMessage({ t: 'ogm.owned-data.port.v1', extra: true }, [dataGame]);
    await vi.waitFor(() => expect(receiver.stats().dropped.invalid).toBe(1));
    expect(onOwnedDataPort).not.toHaveBeenCalled();
    receiver.close();
    expect(() => receiver.sendOwnedDataPort(dataHost)).toThrow();
  });
});
