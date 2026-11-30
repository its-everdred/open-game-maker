import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useThreadStore } from './thread';
import { useExecutorReplyReader } from './useExecutorReplyReader';

const fake = vi.hoisted(() => ({ push: vi.fn(), dispose: vi.fn() }));
vi.mock('../voice-preferences/reply-reader', () => ({ createReplyReader: () => fake }));

it('reads only the active creator’s Executor replies while the thread is open', () => {
  const view = renderHook(() => useExecutorReplyReader('creator', true));
  act(() =>
    useThreadStore.setState({
      owner: 'other',
      journal: [{ id: 'one', role: 'executor', text: 'Private', created_at: '2026-11-30T00:00:00Z', attachments: [] }],
    }),
  );
  expect(fake.push).not.toHaveBeenCalled();
  act(() =>
    useThreadStore.setState({
      owner: 'creator',
      journal: [
        { id: 'two', role: 'operator', text: 'Mine', created_at: '2026-11-30T00:00:00Z', attachments: [] },
        { id: 'three', role: 'executor', text: 'Reply', created_at: '2026-11-30T00:00:01Z', attachments: [] },
      ],
    }),
  );
  expect(fake.push).toHaveBeenCalledOnce();
  expect(fake.push).toHaveBeenCalledWith(expect.objectContaining({ id: 'executor:three', text: 'Reply' }));
  view.unmount();
  expect(fake.dispose).toHaveBeenCalledOnce();
  useThreadStore.setState({ owner: undefined, journal: [] });
});
