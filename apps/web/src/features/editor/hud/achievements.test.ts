import { describe, expect, it, vi } from 'vitest';

import { handleGameEvent } from './achievements';

describe('game achievements', () => {
  it('marks draft achievement toasts as tests without writing achievement storage', () => {
    const toast = vi.fn();
    const store = vi.fn();

    handleGameEvent('achievement', { op: 'award', key: 'find-key', title: 'Found the key' }, 'draft', toast, store);

    expect(toast).toHaveBeenCalledWith('Found the key (test)');
    expect(store).not.toHaveBeenCalled();
  });

  it('ignores non-achievement game events', () => {
    const toast = vi.fn();
    const store = vi.fn();
    handleGameEvent('analytics', { key: 'find-key' }, 'published', toast, store);
    expect(toast).not.toHaveBeenCalled();
    expect(store).not.toHaveBeenCalled();
  });

  it('keeps legacy achievement keys and ignores invalid updates', () => {
    const toast = vi.fn();
    const store = vi.fn();

    handleGameEvent('achievement', 'find-key', 'published', toast, store);
    handleGameEvent('achievement', { op: 'progress', key: 'find-key', value: Infinity }, 'published', toast, store);
    handleGameEvent('achievement', { op: 'progress', key: 'find-key', value: -1 }, 'published', toast, store);
    handleGameEvent('achievement', { op: 'award', key: ' '.repeat(65) }, 'published', toast, store);
    handleGameEvent('achievement', { op: 'unknown', key: 'find-key' }, 'published', toast, store);

    expect(store).toHaveBeenCalledExactlyOnceWith({ op: 'award', key: 'find-key' });
  });
});
