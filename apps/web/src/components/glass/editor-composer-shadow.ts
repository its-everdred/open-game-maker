/* The pinned Aiur element owns its inputs. Apply the canvas editor variant inside its shadow tree. */
export const editorComposerShadow = `
  .card {
    position: relative;
    gap: 0;
    padding: var(--ogm-editor-composer-padding);
    color: var(--ogm-ink-ink);
    background: var(--ogm-glass-fill);
    border: 0;
    border-radius: var(--ogm-radius-xl);
    box-shadow: var(--ogm-component-pane-shadow);
    backdrop-filter: var(--ogm-glass-blur);
    -webkit-backdrop-filter: var(--ogm-glass-blur);
  }
  :host([data-editor-sheet]) .card { box-shadow: none; }
  .card::before {
    position: absolute;
    inset: 0;
    content: '';
    padding: 1px;
    border-radius: inherit;
    background: var(--ogm-glass-edge);
    pointer-events: none;
    mask: var(--ogm-component-mask-gradient) content-box exclude, var(--ogm-component-mask-gradient);
  }
  .row { align-items: flex-end; gap: 8px; flex-wrap: nowrap; }
  textarea {
    order: 1;
    min-height: var(--ogm-editor-composer-input-height);
    padding: 8px 12px;
    font: var(--ogm-editor-composer-input-font);
    line-height: calc(var(--ogm-editor-composer-input-height) - 16px);
    overflow-wrap: break-word;
  }
  textarea::placeholder { color: var(--ogm-component-composer-placeholder); }
  textarea:focus-visible { outline: 2px solid var(--ogm-role-focus); }
  .row > button:not(.send) {
    color: var(--ogm-ink-ink);
    border: 1px solid var(--ogm-component-orb-edge);
    background: var(--ogm-glass-gloss), var(--ogm-component-orb-fill);
    box-shadow: var(--ogm-component-orb-shadow);
    backdrop-filter: var(--ogm-component-orb-blur);
    -webkit-backdrop-filter: var(--ogm-component-orb-blur);
  }
  .row > button svg { width: var(--ogm-orb-icon); height: var(--ogm-orb-icon); }
  .attach svg { stroke-width: 2.2; }
  :host(:not([data-editor-sheet])) .attach, .stop { display: none; }
  .mic { order: 2; position: relative; }
  .mic[data-muted='true']::after {
    content: '';
    position: absolute;
    width: 2px;
    height: 25px;
    border-radius: 2px;
    background: currentColor;
    transform: rotate(-45deg);
  }
  .row > button.voice {
    order: 3;
    color: var(--ogm-ink-dark);
    background: var(--ogm-glass-gloss), var(--ogm-component-live-fill);
  }
  .row > .voice[aria-pressed='true'] { animation: none; }
  .send { order: 4; color: var(--ogm-ink-dark); background: var(--ogm-role-chat); }
  :host(:not([data-recording])) .send:disabled { display: none; }
  :host(:is([data-recording], [data-voice-live], [data-editor-voice-live])) .row {
    display: grid;
    grid-template-columns: repeat(2, var(--ogm-orb-sm)) minmax(0, 1fr) repeat(3, var(--ogm-orb-sm));
    grid-template-rows: auto auto;
    align-items: center;
  }
  :host(:is([data-recording], [data-voice-live], [data-editor-voice-live])) textarea {
    grid-column: 1 / -1;
    grid-row: 1;
    width: 100%;
    padding-inline: 12px;
  }
  :host(:is([data-recording], [data-voice-live], [data-editor-voice-live])) ::slotted([slot='editor-chat']) { grid-area: 2 / 1; }
  :host(:is([data-recording], [data-voice-live], [data-editor-voice-live])) .cancel { grid-area: 2 / 2; }
  :host(:is([data-recording], [data-voice-live], [data-editor-voice-live])) .wave { grid-area: 2 / 3; width: 100%; }
  :host(:is([data-voice-live], [data-editor-voice-live])) .wave { display: flex; }
  :host(:is([data-recording], [data-voice-live], [data-editor-voice-live])) .mic { grid-area: 2 / 4; }
  :host(:is([data-recording], [data-voice-live], [data-editor-voice-live])) .voice { grid-area: 2 / 5; }
  :host(:is([data-recording], [data-voice-live], [data-editor-voice-live])) .send { grid-area: 2 / 6; }
  @media (orientation: landscape) and (max-height: 500px) {
    .attach { display: none; }
  }
`;

export const editorDictationIcon =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>';

export const editorLiveIcon =
  '<svg viewBox="0 0 24 24" stroke-width="2.4" aria-hidden="true"><path d="M4 12h1M8 8v8M12 5v14M16 8v8M20 12h-1"/></svg>';
