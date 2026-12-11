import { expect, it, vi } from 'vitest';

import { createSaveMachine } from './machine.js';

it('waits for a complete async snapshot and keeps changes made while it is pending dirty', async () => {
  let complete!: (value: { saveSchemaVersion: number; data: { value: number } }) => void;
  const serializeAsync = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    )
    .mockResolvedValueOnce({ saveSchemaVersion: 1, data: { value: 2 } });
  const send = vi.fn();
  const machine = createSaveMachine({
    instance: { serialize: () => ({ saveSchemaVersion: 1, data: { value: 0 } }), serializeAsync },
    send,
  });
  machine.markDirty();
  machine.checkpoint();
  expect(send).not.toHaveBeenCalled();
  machine.markDirty();
  complete({ saveSchemaVersion: 1, data: { value: 1 } });
  await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
  machine.checkpoint();
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  expect(send.mock.calls.map((call) => call[1].data.value)).toEqual([1, 2]);
  machine.dispose();
});

it('does not send a stale snapshot that finishes after a restore', async () => {
  let complete!: (value: { saveSchemaVersion: number; data: { value: number } }) => void;
  const send = vi.fn();
  const machine = createSaveMachine({
    instance: {
      serialize: () => ({ saveSchemaVersion: 1, data: { value: 0 } }),
      serializeAsync: () =>
        new Promise<{ saveSchemaVersion: number; data: { value: number } }>((resolve) => {
          complete = resolve;
        }),
    },
    send,
  });
  machine.markDirty();
  machine.checkpoint();
  machine.restored({ saveSchemaVersion: 1, data: { value: 9 } });
  machine.migrated({ saveSchemaVersion: 1, data: { value: 9 } });
  expect(send).toHaveBeenCalledWith('save.write', expect.objectContaining({ reason: 'migration', data: { value: 9 } }));
  complete({ saveSchemaVersion: 1, data: { value: 1 } });
  await Promise.resolve();
  await Promise.resolve();
  expect(send).toHaveBeenCalledOnce();
  machine.dispose();
});
