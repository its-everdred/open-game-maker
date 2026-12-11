import { expect, it, vi } from 'vitest';
import { createModelPreviewCache } from './model-preview-cache';

const preview = { image: 'data:image/png;base64,YQ==', anchorX: 1, anchorY: 1, scale: 1 };

it('keeps more than 64 active models without reloading evicted previews', async () => {
  const notify = vi.fn();
  const load = vi.fn(async () => preview);
  const cache = createModelPreviewCache(notify, vi.fn());
  for (let index = 0; index < 70; index++) cache.get(`model-${index}`, load);
  await vi.waitFor(() => expect(notify).toHaveBeenCalledTimes(70));
  for (let index = 0; index < 70; index++) expect(cache.get(`model-${index}`, load)).toEqual(preview);
  expect(load).toHaveBeenCalledTimes(70);
  cache.dispose();
});

it('notifies a new canvas when a shared pending model finishes', async () => {
  let resolve!: (value: typeof preview) => void;
  const loading = new Promise<typeof preview>((done) => {
    resolve = done;
  });
  const firstNotify = vi.fn();
  const secondNotify = vi.fn();
  const first = createModelPreviewCache(firstNotify, vi.fn());
  const second = createModelPreviewCache(secondNotify, vi.fn());
  first.get('wall', () => loading);
  second.get('wall', () => loading);
  first.dispose();
  resolve(preview);
  await vi.waitFor(() => expect(secondNotify).toHaveBeenCalledOnce());
  expect(firstNotify).not.toHaveBeenCalled();
  expect(second.get('wall')).toEqual(preview);
  second.dispose();
});
