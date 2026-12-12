const reportInterval = 250;

/** Report meaningful game-frame input outside the host's own event tree. */
export function reportInputModality(send: (kind: 'touch' | 'keys') => void, target: Window = window): () => void {
  const last = { touch: -Infinity, keys: -Infinity };
  const report = (kind: 'touch' | 'keys') => {
    const at = Date.now();
    if (at - last[kind] < reportInterval) return;
    last[kind] = at;
    send(kind);
  };
  const pointerdown = (event: PointerEvent) => {
    if (event.pointerType === 'touch') report('touch');
  };
  const keydown = () => report('keys');

  target.addEventListener('pointerdown', pointerdown, true);
  target.addEventListener('keydown', keydown, true);
  return () => {
    target.removeEventListener('pointerdown', pointerdown, true);
    target.removeEventListener('keydown', keydown, true);
  };
}
