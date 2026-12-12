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

it('sends a supplied migration even when an older checkpoint is still being captured', async () => {
  let complete!: (save: { saveSchemaVersion: number; data: { value: number } }) => void;
  const send = vi.fn();
  const machine = createSaveMachine({
    instance: {
      serialize: () => ({ saveSchemaVersion: 1, data: { value: 0 } }),
      serializeAsync: () =>
        new Promise<{ saveSchemaVersion: number; data: { value: number } }>((resolve) => (complete = resolve)),
    },
    send,
  });
  machine.markDirty();
  machine.checkpoint();
  machine.migrated({ saveSchemaVersion: 1, data: { value: 9 } });
  complete({ saveSchemaVersion: 1, data: { value: 1 } });
  await vi.waitFor(() => expect(send).toHaveBeenCalled());
  await Promise.resolve();
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith('save.write', expect.objectContaining({ reason: 'migration', data: { value: 9 } }));
  machine.dispose();
});

it('captures later changes after a migration queued behind an in-flight checkpoint', async () => {
  let complete!: (save: { saveSchemaVersion: number; data: { value: number } }) => void;
  const send = vi.fn();
  const serializeAsync = vi
    .fn()
    .mockImplementationOnce(() => new Promise((resolve) => (complete = resolve)))
    .mockResolvedValueOnce({ saveSchemaVersion: 1, data: { value: 10 } });
  const machine = createSaveMachine({
    instance: { serialize: () => ({ saveSchemaVersion: 1, data: { value: 0 } }), serializeAsync },
    send,
  });
  machine.markDirty();
  machine.checkpoint();
  machine.migrated({ saveSchemaVersion: 1, data: { value: 9 } });
  machine.markDirty();
  machine.checkpoint();
  complete({ saveSchemaVersion: 1, data: { value: 1 } });
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  expect(send.mock.calls.map((call) => [call[1].reason, call[1].data.value])).toEqual([
    ['migration', 9],
    ['checkpoint', 10],
  ]);
  machine.dispose();
});

it('retains a queued migration when the bridge temporarily refuses it', async () => {
  let complete!: (save: { saveSchemaVersion: number; data: { value: number } }) => void;
  const send = vi.fn().mockImplementationOnce(() => {
    throw new Error('bridge busy');
  });
  const onError = vi.fn();
  const serializeAsync = vi
    .fn()
    .mockImplementationOnce(() => new Promise((resolve) => (complete = resolve)))
    .mockResolvedValue({ saveSchemaVersion: 1, data: { value: 10 } });
  const machine = createSaveMachine({
    instance: { serialize: () => ({ saveSchemaVersion: 1, data: { value: 0 } }), serializeAsync },
    send,
    onError,
  });
  machine.markDirty();
  machine.checkpoint();
  machine.migrated({ saveSchemaVersion: 1, data: { value: 9 } });
  complete({ saveSchemaVersion: 1, data: { value: 1 } });
  await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
  machine.checkpoint();
  expect(send.mock.calls[1]?.[1]).toMatchObject({ reason: 'migration', data: { value: 9 } });
  machine.dispose();
});
