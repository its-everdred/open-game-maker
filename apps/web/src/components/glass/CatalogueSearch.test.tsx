import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
const voice = vi.hoisted(() => ({ start: vi.fn(), end: vi.fn(), on: vi.fn() }));
vi.mock('@ogm/voice-client', () => ({
  BrowserDictation: class {
    static isSupported() {
      return true;
    }
    pressStart = voice.start;
    pressEnd = voice.end;
    on = voice.on;
  },
}));
import { CatalogueSearch } from './CatalogueSearch';

describe('catalogue search', () => {
  it('starts and stops dictation from the keyboard and applies final speech', () => {
    let listener: ((value: { kind: string; text: string }) => void) | undefined;
    voice.on.mockImplementation((_event, callback) => {
      listener = callback;
      return () => {};
    });
    const change = vi.fn();
    render(<CatalogueSearch value="" onChange={change} />);
    const button = screen.getByRole('button', { name: 'Dictate' });
    fireEvent.keyDown(button, { key: ' ' });
    fireEvent.keyUp(button, { key: ' ' });
    expect(voice.start).toHaveBeenCalledOnce();
    expect(voice.end).toHaveBeenCalledOnce();
    listener?.({ kind: 'partial', text: 'ignore' });
    listener?.({ kind: 'final', text: 'stone walls' });
    expect(change).toHaveBeenCalledExactlyOnceWith('stone walls');
  }, 30_000);
});

it('does not overwrite newer typing with a late or empty dictation result', () => {
  let listener: ((value: { kind: string; text: string }) => void) | undefined;
  voice.on.mockImplementation((_event, callback) => {
    listener = callback;
    return () => {};
  });
  const change = vi.fn();
  render(<CatalogueSearch value="" onChange={change} />);
  const button = screen.getByRole('button', { name: 'Dictate' });
  fireEvent.keyDown(button, { key: 'Enter' });
  fireEvent.keyUp(button, { key: 'Enter' });
  fireEvent.change(screen.getByRole('textbox', { name: 'Search the catalogue' }), { target: { value: 'typed' } });
  fireEvent.keyDown(button, { key: 'Enter' });
  listener?.({ kind: 'final', text: 'old speech' });
  expect(change).toHaveBeenCalledExactlyOnceWith('typed');
  fireEvent.keyDown(button, { key: 'Enter' });
  fireEvent.keyUp(button, { key: 'Enter' });
  listener?.({ kind: 'final', text: '  ' });
  expect(change).toHaveBeenCalledTimes(1);
}, 30_000);
