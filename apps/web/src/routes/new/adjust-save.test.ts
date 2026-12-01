import { expect, it, vi } from 'vitest';
import { emptyAdjustSaveState, saveAdjustSelection } from './adjust-save';
import { emptyAdjustSelection, toggleAdjustChoice } from './adjust-selection';

it('saves explicit choices in bounded idempotent batches and leaves neutral assets alone', async () => {
  let selection = emptyAdjustSelection();
  selection = toggleAdjustChoice(selection, 'pack', 'wanted', 'want');
  selection = toggleAdjustChoice(selection, 'asset', 'excluded', 'avoid');
  const inventory = [
    ...Array.from({ length: 101 }, (_, i) => ({ id: `asset-${i}`, packId: 'wanted', setIds: [] })),
    { id: 'excluded', packId: 'wanted', setIds: [] },
    { id: 'neutral', packId: 'other', setIds: [] },
  ];
  const request = vi.fn().mockResolvedValue({ assets: [] });
  await saveAdjustSelection('g/1', selection, inventory, request);
  expect(request).toHaveBeenCalledTimes(4);
  expect(request.mock.calls[1]).toEqual([
    '/games/g%2F1/assets/allowlist',
    { method: 'DELETE', json: { ids: ['excluded'] } },
  ]);
  expect(request.mock.calls[2]?.[1].json.ids).toHaveLength(100);
  expect(request.mock.calls[3]?.[1].json.ids).toHaveLength(1);
  expect(JSON.stringify(request.mock.calls)).not.toContain('neutral');
});

it('propagates a failed batch so the user can retry before finishing', async () => {
  const selection = toggleAdjustChoice(emptyAdjustSelection(), 'asset', 'one', 'want');
  const request = vi.fn().mockResolvedValueOnce({ assets: [] }).mockRejectedValue(new Error('offline'));
  await expect(saveAdjustSelection('g', selection, [{ id: 'one', packId: 'p', setIds: [] }], request)).rejects.toThrow(
    'offline',
  );
});

it('removes previously applied wizard selections when a later retry clears them', async () => {
  const selection = toggleAdjustChoice(emptyAdjustSelection(), 'asset', 'one', 'want');
  const request = vi.fn().mockResolvedValue({ assets: [] });
  const managed = emptyAdjustSaveState();
  const inventory = [{ id: 'one', packId: 'p', setIds: [] }];
  await saveAdjustSelection('g', selection, inventory, request, managed);
  await saveAdjustSelection('g', emptyAdjustSelection(), [], request, managed);
  expect(request).toHaveBeenLastCalledWith('/games/g/assets/allowlist', { method: 'DELETE', json: { ids: ['one'] } });
  expect(managed.added.size).toBe(0);
});

it('restores a pre-existing asset if a later retry clears an avoid choice', async () => {
  const selection = toggleAdjustChoice(emptyAdjustSelection(), 'asset', 'one', 'avoid');
  const request = vi.fn().mockResolvedValue({ assets: [{ id: 'one' }] });
  const state = emptyAdjustSaveState();
  const inventory = [{ id: 'one', packId: 'p', setIds: [] }];
  await saveAdjustSelection('g', selection, inventory, request, state);
  await saveAdjustSelection('g', emptyAdjustSelection(), [], request, state);
  expect(request).toHaveBeenLastCalledWith('/games/g/assets/allowlist', { method: 'POST', json: { ids: ['one'] } });
  expect(state.removed.size).toBe(0);
});

it('reconciles a committed write whose response was lost before choices change', async () => {
  const selection = toggleAdjustChoice(emptyAdjustSelection(), 'asset', 'one', 'want');
  const state = emptyAdjustSaveState();
  const request = vi
    .fn()
    .mockResolvedValueOnce({ assets: [] })
    .mockRejectedValueOnce(new Error('response lost'))
    .mockResolvedValueOnce({ assets: [{ id: 'one' }] })
    .mockResolvedValueOnce({});
  await expect(
    saveAdjustSelection('g', selection, [{ id: 'one', packId: 'p', setIds: [] }], request, state),
  ).rejects.toThrow('response lost');
  await saveAdjustSelection('g', emptyAdjustSelection(), [], request, state);
  expect(request).toHaveBeenLastCalledWith('/games/g/assets/allowlist', { method: 'DELETE', json: { ids: ['one'] } });
});
