import { expect, it, vi } from 'vitest';

it('applies player music and effects settings to the app buses', async () => {
  vi.resetModules();
  const context = await import('./context');
  const music = vi.spyOn(context.musicBus.gain, 'setTargetAtTime');
  const effects = vi.spyOn(context.sfxBus.gain, 'setTargetAtTime');
  window.dispatchEvent(new CustomEvent('ogm:player-settings', { detail: { musicVolume: 0.4, volume: 0.25 } }));
  expect(music).toHaveBeenCalledWith(0.2, expect.any(Number), expect.any(Number));
  expect(effects).toHaveBeenCalledWith(0.15, expect.any(Number), expect.any(Number));
});
