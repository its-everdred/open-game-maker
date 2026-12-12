import type { GameManifest } from './game.js';
import type { HostBinding, TouchIcon } from './input.js';

/* Line icons in the app's style (apps/web/src/icons.ts): a 256 grid, 16-unit round strokes, drawn in currentColor. */
const svg = (viewBox: string, body: string) =>
  `<svg viewBox="${viewBox}" width="100%" height="100%" aria-hidden="true" focusable="false" style="display:block">${body}</svg>`;
const line = (body: string) =>
  svg(
    '0 0 256 256',
    `<g fill="none" stroke="currentColor" stroke-width="16" stroke-linecap="round" stroke-linejoin="round">${body}</g>`,
  );

const artwork: Record<TouchIcon, string> = {
  talk: line('<path d="M40 48h176v120H112l-48 40v-40H40Z"/><path d="M72 88h112M72 120h80"/>'),
  run: line(
    '<circle cx="160" cy="40" r="16"/><path d="m136 72-40 40 32 24-40 56M136 72l32 32 40 8M128 136l48 24 24 48"/>',
  ),
  attack: line('<path d="M216 40v40l-96 96-40-40 96-96Z"/><path d="m64 128 64 64M92 164l-52 52"/>'),
  'heavy-attack': line('<path d="M140 116 40 216"/><path d="m137 34 85 85-39 39-85-85Z"/>'),
  block: line('<path d="M128 32 48 64v56c0 56 36 92 80 112 44-20 80-56 80-112V64Z"/>'),
  roll: line('<circle cx="160" cy="128" r="56"/><path d="M160 96a32 32 0 0 1 32 32M32 96h48M16 128h56M32 160h48"/>'),
  use: line(
    '<path d="M88 136V64a16 16 0 0 1 32 0v56V48a16 16 0 0 1 32 0v72V64a16 16 0 0 1 32 0v88c0 44-28 80-72 80-28 0-48-12-64-40l-28-48a16 16 0 0 1 28-16l24 32"/>',
  ),
  cast: line('<path d="M128 32 148 108 224 128 148 148 128 224 108 148 32 128 108 108Z"/>'),
  potion: line(
    '<path d="M96 32h64M112 32v56l-52 88a32 32 0 0 0 28 48h80a32 32 0 0 0 28-48l-52-88V32"/><path d="M76 152h104"/>',
  ),
  heart: line('<path d="M128 204 56 132a44 44 0 0 1 72-62 44 44 0 0 1 72 62Z"/>'),
  flame: line(
    '<path d="M128 32c8 40 72 64 72 128a72 72 0 0 1-144 0c0-28 12-52 32-68 0 24 8 40 24 48-4-40 0-80 16-108Z"/><path d="M128 216a28 28 0 0 1-28-28c0-20 28-44 28-44s28 24 28 44a28 28 0 0 1-28 28Z"/>',
  ),
  map: line('<path d="m32 64 64-24 64 24 64-24v152l-64 24-64-24-64 24Z"/><path d="M96 40v152M160 64v152"/>'),
  inventory: line(
    '<rect x="48" y="80" width="160" height="136" rx="16"/><path d="M96 80V64a32 32 0 0 1 64 0v16M48 136h160M112 136v24h32v-24"/>',
  ),
  jump: line('<path d="M128 184V48M72 104l56-56 56 56M64 216h128"/>'),
  confirm: line('<path d="m48 136 48 48L208 72"/>'),
  back: line('<path d="m64 64 128 128M192 64 64 192"/>'),
  'rotate-cw': line('<path d="M192 72v48h-48M190 118a72 72 0 1 0 4 72"/>'),
  'rotate-ccw': line('<path d="M64 72v48h48M66 118a72 72 0 1 1-4 72"/>'),
  down: line('<path d="M128 40v136M72 120l56 56 56-56M56 216h144"/>'),
  'hard-drop': line('<path d="M128 40v136M72 120l56 56 56-56M56 216h144"/>'),
  left: line('<path d="M208 128H48M104 72l-56 56 56 56"/>'),
  right: line('<path d="M48 128h160M152 72l56 56-56 56"/>'),
  swap: line('<path d="m176 48 32 32-32 32M48 80h160M80 144l-32 32 32 32M208 176H48"/>'),
  pause: line('<path d="M96 64v128M160 64v128"/>'),
  action: line('<circle cx="128" cy="128" r="48"/>'),
};

/* Where a drawing's bounds miss the middle of its 256 grid, by how much; the viewBox moves to meet it. */
const CENTRE: Partial<Record<TouchIcon, [number, number]>> = {
  run: [20, -12],
  block: [0, 4],
  roll: [-12, 0],
  use: [-27, 4],
  inventory: [0, -4],
  jump: [0, 4],
  flame: [0, 4],
  'rotate-cw': [-2, 23],
  'rotate-ccw': [2, 23],
};

export const TOUCH_ICON_SVG = Object.fromEntries(
  Object.entries(artwork).map(([name, icon]) => {
    const [x, y] = CENTRE[name as TouchIcon] ?? [0, 0];
    return [name, icon.replace('viewBox="0 0 256 256"', `viewBox="${x} ${y} 256 256"`)];
  }),
) as Record<TouchIcon, string>;

const faceDots = { north: [48, 24], east: [72, 48], south: [48, 72], west: [24, 48] } as const;
const shoulders = { l1: [12, 22], r1: [55, 22], l2: [12, 56], r2: [55, 56] } as const;
const dpadArms = { up: [37, 15], right: [60, 37], down: [37, 60], left: [15, 37] } as const;
const dpadOutline = '<path d="M36 12h24v24h24v24H60v24H36V60H12V36h24Z"/>';

function faceBadge(position: keyof typeof faceDots | 'faceDiamond'): string {
  return Object.entries(faceDots)
    .map(([face, [x, y]]) => {
      const fill = position === face || position === 'faceDiamond' ? 'currentColor' : 'none';
      return `<circle cx="${x}" cy="${y}" r="8" fill="${fill}"/>`;
    })
    .join('');
}

function shoulderBadge(position: keyof typeof shoulders): string {
  return Object.entries(shoulders)
    .map(([shoulder, [x, y]]) => {
      const fill = position === shoulder ? 'currentColor' : 'none';
      return `<rect x="${x}" y="${y}" width="29" height="18" rx="7" fill="${fill}"/>`;
    })
    .join('');
}

function dpadBadge(position: keyof typeof dpadArms): string {
  const [x, y] = dpadArms[position];
  return `${dpadOutline}<rect x="${x}" y="${y}" width="22" height="22" rx="3" fill="currentColor" stroke="none"/>`;
}

function stickBadge(side: 'left' | 'right'): string {
  return `<circle cx="25" cy="48" r="15"/><circle cx="71" cy="48" r="15"/><circle cx="${side === 'left' ? 25 : 71}" cy="48" r="7" fill="currentColor"/>`;
}

const controllerBadges: Record<HostBinding, string> = {
  north: faceBadge('north'),
  east: faceBadge('east'),
  south: faceBadge('south'),
  west: faceBadge('west'),
  faceDiamond: faceBadge('faceDiamond'),
  l1: shoulderBadge('l1'),
  r1: shoulderBadge('r1'),
  l2: shoulderBadge('l2'),
  r2: shoulderBadge('r2'),
  up: dpadBadge('up'),
  right: dpadBadge('right'),
  down: dpadBadge('down'),
  left: dpadBadge('left'),
  dpad: dpadOutline,
  leftStick: stickBadge('left'),
  rightStick: stickBadge('right'),
  l3: stickBadge('left'),
  r3: stickBadge('right'),
  start: '<path d="M34 28l32 20-32 20Z" fill="currentColor"/>',
  select: '<path d="M27 48h42"/>',
  menu: '<path d="M27 30h42m-42 18h42m-42 18h42"/>',
};

/** Compose the shared action icon and a letter-free physical position in one prompt SVG. */
export function controlGlyphSvg(icon: TouchIcon, position?: HostBinding): string {
  const action = TOUCH_ICON_SVG[icon];
  if (!position) return action;
  const main = action.replace('width="100%" height="100%"', 'width="256" height="256"');
  const badge = `<g data-gm-controller-badge="true" transform="translate(256 80)" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${controllerBadges[position]}</g>`;
  return svg('0 0 352 256', main + badge).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
}

/** First match wins, so the narrower words (counter-clockwise, hard drop, heavy attack) come before the broader ones. */
const BY_NAME: [RegExp, TouchIcon][] = [
  [/\bccw\b|counter ?clockwise|anti ?clockwise/u, 'rotate-ccw'],
  [/rotate|\bturn\b|\bcw\b|\bspin\b/u, 'rotate-cw'],
  [/hard drop|slam/u, 'hard-drop'],
  [/heavy|charge|smash|power/u, 'heavy-attack'],
  [/attack|strike|slash|melee|\bhit\b|punch|sword/u, 'attack'],
  [/fire|shoot|cast|spell|magic|special/u, 'cast'],
  [/block|guard|shield|parry|defend/u, 'block'],
  [/roll|dodge|dash|evade/u, 'roll'],
  [/potion|heal|drink/u, 'potion'],
  [/\bmap\b/u, 'map'],
  [/inventory|\bbag\b|items/u, 'inventory'],
  [/\buse\b|interact|talk|grab|pick|open|take/u, 'use'],
  [/confirm|accept|\bok\b|select|start/u, 'confirm'],
  [/back|cancel|close|exit|return/u, 'back'],
  [/pause|menu/u, 'pause'],
  [/hold|swap|switch/u, 'swap'],
  [/drop|down|crouch/u, 'down'],
  [/jump|\bup\b/u, 'jump'],
  [/\bleft\b/u, 'left'],
  [/\bright\b/u, 'right'],
];

/** The icon an undeclared button gets from its action's spoken words; `action` when nothing matches, never a letter. */
export function iconForWords(words: string): TouchIcon {
  const lower = words.toLowerCase();
  return BY_NAME.find(([pattern]) => pattern.test(lower))?.[1] ?? 'action';
}

/** `rotateCCW` → `Rotate CCW`, `soft_drop` → `Soft drop`: what a player hears, never the raw id. */
export function actionLabel(action: string): string {
  const words = action
    .replace(/[_-]+/gu, ' ')
    .replace(/([a-z0-9])([A-Z])/gu, '$1 $2')
    .trim()
    .split(/\s+/u)
    .map((word) => (word === word.toUpperCase() ? word : word.toLowerCase()));
  const text = words.join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The game's declared icon for a button, else one picked from the action's words; never a letter or the raw id. */
export function actionIcon(action: string, declared?: GameManifest['inputs']['icons']): TouchIcon {
  return (
    (declared && Object.hasOwn(declared, action) ? declared[action] : undefined) ?? iconForWords(actionLabel(action))
  );
}
