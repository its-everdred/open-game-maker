/** The sole game-owned file outside its game directory. */
export function isGameAllowlistPath(path: string, gamePath: string): boolean {
  const match = /^games\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/u.exec(gamePath);
  return match !== null && path === `docs/${match[1]}/assets.allow.json`;
}
