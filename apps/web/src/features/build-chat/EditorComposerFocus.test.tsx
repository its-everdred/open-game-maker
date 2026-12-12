import { createElement, useRef } from 'react';
import { defineComposer, type AiurComposer as ComposerElement } from '@aiur/conversation';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { destroy, init, setFocus } from '@noriginmedia/norigin-spatial-navigation';
import { expect, it, vi } from 'vitest';
import { FocusZone } from '../../lib/input';
import { EditorComposerFocus } from './EditorComposerFocus';

function TestComposer() {
  const composerRef = useRef<ComposerElement>(null);
  return (
    <FocusZone id="editor-chat">
      {createElement('aiur-composer', { ref: composerRef })}
      <EditorComposerFocus composerRef={composerRef} open />
    </FocusZone>
  );
}

it('routes spatial focus to the available shadow control as the composer changes', async () => {
  defineComposer();
  init({ shouldFocusDOMNode: true });
  try {
    const { container } = render(<TestComposer />);
    const composer = container.querySelector('aiur-composer')!;
    const shadow = composer.shadowRoot!;
    const mic = shadow.querySelector('[part="mic"]');
    const send = shadow.querySelector('[part="send"]');
    await act(async () => {
      composer.adapters = { dictation: { start: async () => ({ stop: async () => '' }) } };
    });
    act(() => setFocus('editor-chat'));
    expect(shadow.activeElement).toBe(mic);

    await act(async () => {
      composer.adapters = {};
      composer.value = 'Edit the cellar';
    });
    act(() => setFocus('editor-chat'));
    expect(shadow.activeElement).toBe(send);
  } finally {
    cleanup();
    destroy();
  }
});

it('lets a gamepad arrow reach spatial navigation from the composer textarea', () => {
  defineComposer();
  const { container } = render(<TestComposer />);
  const input = container.querySelector('aiur-composer')!.shadowRoot!.querySelector('textarea')!;
  input.focus();
  const onDirection = vi.fn();

  window.addEventListener('keydown', onDirection, { once: true });
  try {
    fireEvent.keyDown(input, { key: 'ArrowRight', composed: true });
    expect(onDirection).toHaveBeenCalledOnce();
  } finally {
    window.removeEventListener('keydown', onDirection);
  }
});
