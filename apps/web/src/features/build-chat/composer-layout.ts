/** Layout overrides for the pinned upstream composer's shadow DOM. */
export function composerLayout(reading: 'inline' | 'stacked', draftOnly: boolean, attachmentsEnabled: boolean) {
  return `
    :host { min-width: 0; }
    .card { grid-template-columns: minmax(0, 1fr); gap: 0; padding: 5px; }
    .row { gap: 8px; align-items: center; }
    textarea { min-width: 0; overflow-wrap: anywhere; }
    .voice { display: none !important; }
    ${reading === 'inline' ? '.row { flex-wrap: nowrap; }' : ''}
    :host([data-recording]) .row, :host([data-live-call]) .row {
      display: grid;
      grid-template-columns: var(--_button) minmax(0, 1fr) repeat(3, var(--_button));
    }
    :host([data-recording]) textarea, :host([data-live-call]) textarea {
      grid-area: 1 / 1 / 2 / -1;
      width: 100%;
      padding-inline: 4px;
    }
    :host([data-recording]) .cancel, :host([data-live-call]) .attach { grid-area: 2 / 1; }
    :host([data-recording]) .wave, :host([data-live-call]) .wave { grid-area: 2 / 2; }
    :host([data-live-call]) .wave { display: flex !important; }
    :host([data-recording]) .stop, :host([data-live-call]) .stop { grid-area: 2 / 3; }
    :host([data-recording]) .mic, :host([data-live-call]) .mic { grid-area: 2 / 4; }
    :host([data-recording]) .send, :host([data-live-call]) .send { grid-area: 2 / 5; }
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
