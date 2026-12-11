import { expect, it, vi } from 'vitest';

import { attachPort } from '../src/port.js';
import { closePorts, ports, validate } from './helpers.js';

function bundle(size: number) {
  const bytes = new Uint8Array(size);
  bytes.set(new TextEncoder().encode('OGMSAV01'));
  bytes[size - 1] = 255;
  return bytes;
}

it('transports a bounded binary save without serializing the bytes to JSON', async () => {
  const [left, right] = ports();
  const received = vi.fn();
  const sender = attachPort(left, { validate, onMessage: vi.fn() });
  const receiver = attachPort(right, { validate, onMessage: received });
  const bytes = bundle(1024 * 1024);
  sender.send({ v: 1, id: 's1', t: 'save.write', payload: { saveSchemaVersion: 1, data: bytes } });
  await vi.waitFor(() => expect(received).toHaveBeenCalledOnce());
  expect(Buffer.compare(Buffer.from(received.mock.calls[0]?.[0].payload.data), Buffer.from(bytes))).toBe(0);
  sender.close();
  receiver.close();
  closePorts(left, right);
});

it('refuses oversized binary saves and binary data on unrelated messages', () => {
  const [left, right] = ports();
  const bridge = attachPort(left, { validate, onMessage: vi.fn() });
  expect(() =>
    bridge.send({ v: 1, id: 'valid', t: 'save.write', payload: { saveSchemaVersion: 1, data: bundle(512 * 1024) } }),
  ).not.toThrow();
  expect(() =>
    bridge.send({
      v: 1,
      id: 's1',
      t: 'save.write',
      payload: { saveSchemaVersion: 1, data: bundle(8 * 1024 * 1024 + 1) },
    }),
  ).toThrow();
  expect(() => bridge.send({ v: 1, id: 'x1', t: 'other', payload: { data: bundle(512 * 1024) } })).toThrow();
  bridge.close();
  closePorts(left, right);
});
