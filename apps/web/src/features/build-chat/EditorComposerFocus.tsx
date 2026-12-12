import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import type { AiurComposer as ComposerElement } from '@aiur/conversation';
import { useFocusable } from '../../lib/input';

const COMPOSER_BUTTONS = 'button:is([part="attach"], [part="mic"], [part="voice"], [part="cancel"], [part="send"])';

/** Register the pinned composer’s real controls with the editor’s spatial focus zone. */
export function EditorComposerFocus({
  composerRef,
  open,
}: {
  composerRef: RefObject<ComposerElement | null>;
  open: boolean;
}) {
  const [buttons, setButtons] = useState<HTMLButtonElement[]>([]);
  useEffect(() => {
    const composer = composerRef.current;
    if (!composer) return;
    let mounted = true;
    let cleanup: (() => void) | undefined;
    function connect() {
      const shadow = composer?.shadowRoot;
      if (!mounted || !shadow) return;
      const shadowButtons = [...shadow.querySelectorAll<HTMLButtonElement>(COMPOSER_BUTTONS)];
      const chat = composer.querySelector<HTMLButtonElement>('button[slot="editor-chat"]');
      const controls = chat ? [chat, ...shadowButtons] : shadowButtons;
      const update = () => {
        const visible = controls.filter(
          (button) => !button.hidden && !button.disabled && getComputedStyle(button).display !== 'none',
        );
        setButtons((previous) =>
          previous.length === visible.length && previous.every((button, index) => button === visible[index])
            ? previous
            : visible,
        );
      };
      const observer = new MutationObserver(update);
      observer.observe(shadow, { subtree: true, attributes: true, attributeFilter: ['hidden', 'disabled'] });
      observer.observe(composer, {
        attributes: true,
        attributeFilter: ['data-recording', 'data-voice-live', 'data-voice-starting'],
      });
      const input = shadow.querySelector('textarea');
      const preserveCaret = (event: KeyboardEvent) => {
        // Native arrows edit text; synthetic gamepad arrows move spatial focus.
        if (event.isTrusted && event.key.startsWith('Arrow')) event.stopPropagation();
      };
      input?.addEventListener('keydown', preserveCaret);
      update();
      cleanup = () => {
        observer.disconnect();
        input?.removeEventListener('keydown', preserveCaret);
      };
    }
    if (composer.shadowRoot) connect();
    else void customElements.whenDefined(composer.localName).then(connect);
    return () => {
      mounted = false;
      cleanup?.();
    };
    // Opening or minimising the conversation swaps the slotted Chat orb.
  }, [composerRef, open]);

  return buttons.map((button) => <SpatialButton key={button.getAttribute('part') ?? 'chat'} button={button} />);
}

function SpatialButton({ button }: { button: HTMLButtonElement }) {
  const { ref, focusSelf } = useFocusable();
  useLayoutEffect(() => {
    ref.current = button;
  }, [button, ref]);
  useEffect(() => {
    const onFocus = () => focusSelf();
    const preserveEnter = (event: KeyboardEvent) => {
      // Native Enter and the gamepad poller already activate the focused button.
      if (event.key === 'Enter') event.stopPropagation();
    };
    button.addEventListener('focus', onFocus);
    button.addEventListener('keydown', preserveEnter);
    const root = button.getRootNode();
    if ((root instanceof Document || root instanceof ShadowRoot) && root.activeElement === button) onFocus();
    return () => {
      button.removeEventListener('focus', onFocus);
      button.removeEventListener('keydown', preserveEnter);
    };
  }, [button, focusSelf]);
  return null;
}
