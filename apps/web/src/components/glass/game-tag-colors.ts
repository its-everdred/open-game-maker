const gameTagHues = new Map<string, number>([
  ['adventure', 24],
  ['battle', 165],
  ['bit16', 66],
  ['cool', 60],
  ['coop', 47],
  ['cozy', 180],
  ['cute', 90],
  ['dungeon', 0],
  ['epic', 210],
  ['forest', 30],
  ['funny', 270],
  ['ocean', 120],
  ['online', 141],
  ['platformer', 189],
  ['racing', 94],
  ['retro', 0],
  ['rpg', 47],
  ['shooter', 0],
  ['snow', 210],
  ['solo', 0],
  ['sports', 71],
  ['strategy', 118],
  ['toy3d', 198],
  ['versus', 94],
]);

export function gameTagColor(key: string): string | undefined {
  const hue = gameTagHues.get(key);
  return hue === undefined ? undefined : `hsl(${hue} 72% 66%)`;
}
