import { describe, expect, it, vi } from 'vitest';
import { boundedCapture, hasScrollOffset, pointLabel, pointTarget } from './point';

describe('pointing at an element', () => {
  it('names the nearest library component rather than its child', () => {
    const item = document.createElement('div');
    item.className = 'ogm-glass-row ogm-glass-menu-item';
    const child = document.createElement('span');
    item.append(child);
    expect(pointTarget(child)).toEqual({ element: item, component: 'GlassMenuItem' });
  });

  it('distinguishes a textarea and falls back to a tag and class', () => {
    const textarea = document.createElement('textarea');
    textarea.className = 'ogm-glass-input';
    expect(pointTarget(textarea).component).toBe('GlassTextarea');
    const div = document.createElement('div');
    div.className = 'foo bar';
    expect(pointTarget(div).component).toBe('div.foo');
  });

  it.each([
    ['ogm-glass-pane ogm-glass-sheet', 'GlassSheet'],
    ['ogm-glass-pane ogm-glass-sheet ogm-dialog', 'GlassDialog'],
    ['ogm-glass-pane ogm-glass-menu', 'GlassMenu'],
    ['ogm-glass-pane ogm-glass-toast', 'GlassToast'],
  ])('names the specific component for %s', (classes, expected) => {
    const element = document.createElement('div');
    element.className = classes;
    expect(pointTarget(element).component).toBe(expected);
  });

  it('removes brackets and line breaks from labels carried in the note', () => {
    const element = document.createElement('div');
    element.setAttribute('aria-label', '[New]\n game');
    expect(pointLabel(element)).toBe('New game');
  });

  it('continues without a crop if capture never finishes', async () => {
    vi.useFakeTimers();
    try {
      const result = boundedCapture(new Promise<Blob | undefined>(() => {}));
      await vi.advanceTimersByTimeAsync(10_000);
      await expect(result).resolves.toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('recognizes a selected element inside a scrolled container', () => {
    const container = document.createElement('div');
    const selected = document.createElement('button');
    container.append(selected);
    expect(hasScrollOffset(selected)).toBe(false);
    container.scrollTop = 30;
    expect(hasScrollOffset(selected)).toBe(true);
  });
});
