import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const renderModel = vi.hoisted(() => vi.fn());
vi.mock('./scenery-thumbnail-renderer', () => ({ renderSceneryThumbnail: renderModel }));
import { SceneryThumbnail } from './SceneryThumbnail';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function mockVisibility() {
  let notify!: IntersectionObserverCallback;
  const observe = vi.fn();
  const disconnect = vi.fn();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        notify = callback;
      }
      observe = observe;
      disconnect = disconnect;
    },
  );
  return {
    disconnect,
    setVisible: (isIntersecting: boolean) =>
      notify([{ isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver),
  };
}

describe('SceneryThumbnail', () => {
  it('waits until the item enters the viewport before loading its model', async () => {
    const { disconnect, setVisible } = mockVisibility();
    renderModel.mockResolvedValue('data:image/png;base64,YQ==');
    render(<SceneryThumbnail url="/locked/tree.glb" />);
    expect(renderModel).not.toHaveBeenCalled();
    setVisible(true);
    await waitFor(() => expect(renderModel).toHaveBeenCalledOnce());
    expect(disconnect).toHaveBeenCalled();
  });
  it('renders the locked model thumbnail when the palette item is visible', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    renderModel.mockResolvedValue('data:image/png;base64,YQ==');
    render(<SceneryThumbnail url="/locked/tree.glb" />);
    await waitFor(() => expect(screen.getByRole('presentation')).toHaveAttribute('src', 'data:image/png;base64,YQ=='));
    expect(renderModel).toHaveBeenCalledWith('/locked/tree.glb');
  });
  it('retries a failed first render instead of staying blank', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    renderModel.mockRejectedValueOnce(new Error('cold load')).mockResolvedValue('data:image/png;base64,YQ==');
    render(<SceneryThumbnail url="/locked/tree.glb" />);
    await waitFor(() => expect(screen.getByRole('presentation')).toHaveAttribute('src', 'data:image/png;base64,YQ=='), {
      timeout: 2_000,
    });
    expect(renderModel).toHaveBeenCalledTimes(2);
  });
  it('defers a retry until the tile scrolls back into view', async () => {
    vi.useFakeTimers();
    try {
      const { setVisible } = mockVisibility();
      renderModel.mockRejectedValueOnce(new Error('cold load')).mockResolvedValue('data:image/png;base64,YQ==');
      render(<SceneryThumbnail url="/locked/tree.glb" />);
      setVisible(true);
      await vi.advanceTimersByTimeAsync(0);
      expect(renderModel).toHaveBeenCalledOnce();

      setVisible(false);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(renderModel).toHaveBeenCalledOnce();

      await act(async () => {
        setVisible(true);
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(renderModel).toHaveBeenCalledTimes(2);
      expect(screen.getByRole('presentation')).toHaveAttribute('src', 'data:image/png;base64,YQ==');
    } finally {
      vi.useRealTimers();
    }
  });
  it('gives up after three retries and stops retrying once unmounted', async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal('IntersectionObserver', undefined);
      renderModel.mockRejectedValue(new Error('broken model'));
      render(<SceneryThumbnail url="/locked/tree.glb" />);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(renderModel).toHaveBeenCalledTimes(4);

      renderModel.mockClear();
      const { unmount } = render(<SceneryThumbnail url="/locked/rock.glb" />);
      await vi.advanceTimersByTimeAsync(0);
      expect(renderModel).toHaveBeenCalledOnce();
      unmount();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(renderModel).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
});
