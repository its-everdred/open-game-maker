/** Keep the host's stall timer alive during engine startup, but do not hide a hung engine forever. */
export function startupHeartbeat(send: () => void): () => void {
  let remaining = 12;
  const timer = setInterval(() => {
    send();
    if (--remaining === 0) clearInterval(timer);
  }, 10_000);
  return () => clearInterval(timer);
}
