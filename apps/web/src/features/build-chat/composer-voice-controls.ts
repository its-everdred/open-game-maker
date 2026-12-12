import type { AiurComposer, ComposerErrorDetail } from '@aiur/conversation';
import type { Dispatch, KeyboardEvent as ReactKeyboardEvent, RefObject, SetStateAction } from 'react';

export type VoiceMenu = {
  trigger: HTMLButtonElement;
  dictate?: () => void;
  converse: () => void;
};

export function handleComposerKey(event: ReactKeyboardEvent<HTMLElement>, menu: HTMLElement | null) {
  const target = event.nativeEvent.composedPath()[0];
  if (event.key === 'Enter') {
    // The app's spatial navigation owns Enter at the window. Keep native buttons in this composer operable.
    if (target instanceof HTMLButtonElement) event.stopPropagation();
    // The gamepad dispatches its Enter on the shadow host, since document.activeElement is retargeted.
    if (target instanceof HTMLElement && target.shadowRoot?.activeElement instanceof HTMLButtonElement) {
      event.preventDefault();
      event.stopPropagation();
      target.shadowRoot.activeElement.click();
    }
  } else if (
    target instanceof HTMLButtonElement &&
    menu?.contains(target) &&
    (event.key === 'ArrowDown' || event.key === 'ArrowUp')
  ) {
    event.preventDefault();
    event.stopPropagation();
    const options = menu.querySelectorAll<HTMLButtonElement>('button');
    const next = event.key === 'ArrowDown' ? options.length - 1 : 0;
    options[next]?.focus();
  }
}

/** Connects the app's mic menu and live call to the pinned composer's native controls. */
export function bindComposerVoiceControls(
  element: AiurComposer,
  {
    canChooseVoice,
    canDictate,
    microphoneMuted,
    setMuted,
    voiceBusy,
    endCall,
    setVoiceMenu,
  }: {
    canChooseVoice: boolean;
    canDictate: boolean;
    microphoneMuted: RefObject<boolean>;
    setMuted(muted: boolean, live: boolean): void;
    voiceBusy(): boolean;
    endCall(): void;
    setVoiceMenu: Dispatch<SetStateAction<VoiceMenu | null>>;
  },
) {
  const microphone = element.shadowRoot?.querySelector<HTMLButtonElement>('[part="mic"]');
  const stop = element.shadowRoot?.querySelector<HTMLButtonElement>('[part="stop"]');
  const stopIcon = stop?.querySelector('svg');
  const stopPath = stopIcon?.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path');
  if (stopPath) stopIcon?.replaceChildren(stopPath);
  const isLive = () => element.hasAttribute('data-live-call');
  const isVoiceActive = () => element.hasAttribute('data-recording') || isLive();
  const syncControls = () => {
    if (stop) {
      const hide = !isVoiceActive();
      if (stop.hidden !== hide) stop.hidden = hide;
      stop.setAttribute('aria-label', isLive() ? 'End voice conversation' : 'Stop dictation');
      stopPath?.setAttribute('d', isLive() ? 'M6 6l12 12M18 6L6 18' : 'M5 12.5l4.5 4.5L19 7.5');
    }
    if (!microphone) return;
    const shouldHide = !isLive() && (isVoiceActive() || (!canDictate && !canChooseVoice));
    if (microphone.hidden !== shouldHide) microphone.hidden = shouldHide;
    if (isVoiceActive()) {
      microphone.removeAttribute('aria-expanded');
      microphone.setAttribute('aria-pressed', String(microphoneMuted.current));
      microphone.setAttribute('aria-label', microphoneMuted.current ? 'Unmute microphone' : 'Mute microphone');
      microphone.dataset.muted = String(microphoneMuted.current);
      element.toggleAttribute('data-mic-muted', microphoneMuted.current);
      microphone.style.opacity = microphoneMuted.current ? '0.58' : '1';
    } else {
      microphone.removeAttribute('aria-pressed');
      microphone.setAttribute('aria-label', canChooseVoice ? 'Choose voice mode' : 'Dictate');
      if (!canChooseVoice) microphone.removeAttribute('aria-expanded');
      else if (!microphone.hasAttribute('aria-expanded')) microphone.setAttribute('aria-expanded', 'false');
      delete microphone.dataset.muted;
      element.removeAttribute('data-mic-muted');
      microphone.style.opacity = '';
      microphoneMuted.current = false;
    }
  };
  const toggleMicrophone = () => {
    if (!isVoiceActive()) return;
    microphoneMuted.current = !microphoneMuted.current;
    setMuted(microphoneMuted.current, isLive());
    syncControls();
  };
  let chooseDictation = false;
  const startConversation = () => {
    const adapter = element.adapters.voice;
    if (!adapter || voiceBusy()) return;
    const draft = element.value;
    element.value = '';
    let ended = false;
    void adapter
      .start({
        initialText: draft.trim(),
        onEnd: () => {
          ended = true;
        },
      })
      .then(() => {
        if (!ended && element.isConnected) stop?.focus();
      })
      .catch((error: unknown) => {
        // Once the socket runs the adapter owns restoration and delivery acknowledgement.
        if (!ended && element.isConnected) element.value = draft;
        element.dispatchEvent(
          new CustomEvent<ComposerErrorDetail>('aiur-composer-error', {
            bubbles: true,
            composed: true,
            detail: { action: 'voice', error },
          }),
        );
      });
  };
  const microphonePress = (event: Event) => {
    if (!microphone || !event.composedPath().includes(microphone)) return;
    // In chooser mode the upstream mic must leave the click available to the browser.
    if (!isVoiceActive()) {
      const busy = voiceBusy();
      if (busy) event.preventDefault();
      if (busy || canChooseVoice) event.stopPropagation();
      return;
    }
    if (event.type !== 'pointerdown' || (event as PointerEvent).button > 0) return;
    event.preventDefault();
    event.stopPropagation();
    toggleMicrophone();
  };
  const controlsClick = (event: MouseEvent) => {
    const path = event.composedPath();
    if (stop && isLive() && path.includes(stop)) {
      event.stopPropagation();
      endCall();
      if (element.value || element.attachments.length) element.focus();
      else microphone?.focus();
      return;
    }
    if (!microphone || !path.includes(microphone) || chooseDictation) return;
    if (isVoiceActive()) {
      if (event.detail !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      toggleMicrophone();
      return;
    }
    if (voiceBusy()) {
      event.stopPropagation();
      return;
    }
    if (!canChooseVoice) return;
    event.stopPropagation();
    setVoiceMenu((current) =>
      current
        ? null
        : {
            trigger: microphone,
            ...(canDictate
              ? {
                  dictate: () => {
                    chooseDictation = true;
                    microphone.click();
                    chooseDictation = false;
                  },
                }
              : {}),
            converse: startConversation,
          },
    );
  };
  const stateObserver = new MutationObserver(syncControls);
  stateObserver.observe(element, { attributes: true, attributeFilter: ['data-recording', 'data-live-call'] });
  if (microphone) stateObserver.observe(microphone, { attributes: true, attributeFilter: ['hidden'] });
  if (stop) stateObserver.observe(stop, { attributes: true, attributeFilter: ['hidden'] });
  syncControls();
  element.addEventListener('pointerdown', microphonePress, true);
  element.addEventListener('touchstart', microphonePress, true);
  element.addEventListener('click', controlsClick, true);
  return {
    sync: syncControls,
    dispose() {
      stateObserver.disconnect();
      element.removeEventListener('pointerdown', microphonePress, true);
      element.removeEventListener('touchstart', microphonePress, true);
      element.removeEventListener('click', controlsClick, true);
    },
  };
}
