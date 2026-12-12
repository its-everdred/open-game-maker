/** Layout overrides for the pinned upstream composer's shadow DOM. */
export function composerLayout(reading: 'inline' | 'stacked', draftOnly: boolean, attachmentsEnabled: boolean) {
  return `
    :host { min-width: 0; }
    .card { grid-template-columns: minmax(0, 1fr); gap: 4px; }
    .row { gap: 8px; align-items: center; }
    textarea { min-width: 0; padding-inline: 6px; font-weight: 600; overflow-wrap: anywhere; }
    button svg { width: 18px; height: 18px; }
    .voice { display: none !important; }
    ${reading === 'inline' ? '.row { flex-wrap: nowrap; }' : ''}
    .card:has(textarea:placeholder-shown):not(:has(.attachments > *)) .send:disabled { display: none; }
    ${
      draftOnly
        ? ''
        : ':host(:not([data-recording], [data-live-call])) .card:has(textarea:not(:placeholder-shown), .attachments > *) .mic { display: none; }'
    }
    :host([data-recording]) .row, :host([data-live-call]) .row {
      display: grid;
      grid-template-columns: var(--_button) minmax(0, 1fr) var(--_button);
    }
    :host([data-recording]) textarea, :host([data-live-call]) textarea {
      grid-area: 1 / 1 / 2 / -1;
      width: 100%;
    }
    :host([data-recording]) textarea:placeholder-shown { display: none; }
    :host([data-recording]) .cancel, :host([data-live-call]) .mic { grid-area: 2 / 1; }
    :host([data-recording]) .wave, :host([data-live-call]) .wave { grid-area: 2 / 2; }
    .wave { justify-content: flex-start; padding-inline: 6px; }
    .wave i:nth-last-child(n + 8) { display: none; }
    .wave::after { content: 'Listening'; margin-inline-start: 7px; font-weight: 700; color: var(--_fg); }
    :host([data-live-call]) .wave { display: flex; }
    :host([data-live-call]) .wave::after { content: 'Talking live'; }
    :host([data-recording]) .stop, :host([data-live-call]) .stop { grid-area: 2 / 3; }
    :host([data-recording]) .send, :host([data-recording]) .mic { display: none; }
    :host([data-live-call]) .attach { grid-area: 1 / 1; }
    :host([data-live-call]) textarea { grid-area: 1 / 2 / 2 / -1; }
    :host([data-live-call]) .attach[hidden] + textarea { grid-column-start: 1; }
    :host([data-live-call]) .row:has(textarea:not(:placeholder-shown)) textarea,
    :host([data-live-call]) .card:has(.attachments > *) textarea { grid-column-end: 3; }
    :host([data-live-call]) .send { grid-area: 1 / 3; }
    .mic[data-muted='true'] { position: relative; }
    .mic[data-muted='true']::after {
      content: '';
      position: absolute;
      width: 2px;
      height: 25px;
      border-radius: 2px;
      background: currentColor;
      transform: rotate(-45deg);
    }
    :host([data-mic-muted]) .wave i { transition:none; }
    ${draftOnly ? '.send { display: none !important; }' : ''}
    ${!attachmentsEnabled || draftOnly ? '.attach { display: none !important; }' : ''}
  `;
}
