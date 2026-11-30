import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AudioPreview } from './AudioPreview';

const calls = vi.hoisted(() => ({
  play: vi.fn().mockResolvedValue(undefined),
  pause: vi.fn(),
  select: vi.fn(),
  seek: vi.fn().mockResolvedValue(undefined),
  dispose: vi.fn(),
  setLoop: vi.fn(),
}));
vi.mock('./audio-preview-engine', () => ({
  waveform: () => [0.2, 0.8],
  AudioPreviewEngine: class {
    position = 0;
    play = calls.play;
    pause = calls.pause;
    select = calls.select;
    seek = calls.seek;
    dispose = calls.dispose;
    setLoop = calls.setLoop;
  },
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
it('plays, switches and scrubs the decoded tracks', async () => {
  vi.stubGlobal(
    'AudioContext',
    class {
      decodeAudioData = vi.fn().mockResolvedValue({ duration: 10 });
      close = vi.fn();
    },
  );
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }));
  const view = render(
    <AudioPreview
      tracks={[
        { url: '/a', title: 'A song', pack: 'Pack', license: 'CC0' },
        { url: '/b', title: 'B song', pack: 'Pack', license: 'CC0' },
      ]}
    />,
  );
  const play = screen.getByRole('button', { name: 'Play' });
  await waitFor(() => expect(play).toBeEnabled());
  fireEvent.click(play);
  await waitFor(() => expect(calls.play).toHaveBeenCalledOnce());
  fireEvent.click(screen.getByRole('button', { name: 'Switch A and B at the same time' }));
  expect(calls.select).toHaveBeenCalledWith(1);
  fireEvent.change(screen.getByRole('slider', { name: 'Scrub B song' }), { target: { value: '3' } });
  expect(calls.seek).toHaveBeenCalledWith(3);
  view.unmount();
  expect(calls.dispose).toHaveBeenCalledOnce();
});
