let muted = false;
try {
  muted = localStorage.getItem('ogm.sound') === 'off';
} catch {
  // Storage may be unavailable.
}

export const isStudioMuted = () => muted;
export function setStudioMuted(value: boolean) {
  muted = value;
  window.dispatchEvent(new CustomEvent('ogm:studio-muted', { detail: value }));
}
