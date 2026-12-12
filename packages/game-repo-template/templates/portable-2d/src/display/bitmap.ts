import type { MiniCanvas, MiniContext } from '@gm/sdk/mini';

// Original 5×7 glyphs. Each digit encodes one row as a five-bit mask.
const rows: Readonly<Record<string, string>> = {
  A: 'ehhvhhh',
  B: 'uhhuhhu',
  C: 'ehggghe',
  D: 'uhhhhhu',
  E: 'vgguggv',
  F: 'vgguggg',
  G: 'ehgnnhe',
  H: 'hhhvhhh',
  I: 'e44444e',
  J: '7222iic',
  K: 'hikokih',
  L: 'ggggggv',
  M: 'hrllhhh',
  N: 'hpljhhh',
  O: 'ehhhhhe',
  P: 'uhhuggg',
  Q: 'ehhhlid',
  R: 'uhhuikh',
  S: 'fgge11u',
  T: 'v444444',
  U: 'hhhhhhe',
  V: 'hhhhha4',
  W: 'hhhllra',
  X: 'hha4ahh',
  Y: 'hha4444',
  Z: 'v1248gv',
  '0': 'ehjlnhe',
  '1': '4c4444e',
  '2': 'eh1248v',
  '3': 'u11411u',
  '4': '26aiv22',
  '5': 'vggu11u',
  '6': 'egguhhe',
  '7': 'v124888',
  '8': 'ehhehhe',
  '9': 'ehhf11e',
  '?': 'eh12404',
  '-': '000v000',
  '.': '0000066',
  ' ': '0000000',
};

const pixelFont = '16px latchlight';

export function bitmapCanvas(source: MiniCanvas): MiniCanvas {
  const context = source.getContext('2d');
  const fonts: string[] = [];
  let font = pixelFont;
  const draw: MiniContext['fillText'] = (text, x, y) => {
    const scale = Math.max(1, Math.floor(Number.parseInt(font, 10) / 8));
    const advance = 6 * scale;
    const characters = Array.from(text.toUpperCase());
    const width = characters.length * advance - scale;
    const left =
      context.textAlign === 'center' ? x - Math.floor(width / 2) : context.textAlign === 'right' ? x - width : x;
    const height = 7 * scale;
    const top =
      context.textBaseline === 'middle'
        ? y - Math.floor(height / 2)
        : context.textBaseline === 'alphabetic'
          ? y - height
          : y;
    for (const [index, character] of characters.entries()) {
      const glyph = rows[character] ?? rows['?']!;
      for (let line = 0; line < 7; line++) {
        const bits = Number.parseInt(glyph[line]!, 32);
        for (let column = 0; column < 5; column++) {
          if (bits & (16 >> column)) {
            context.fillRect(left + index * advance + column * scale, top + line * scale, scale, scale);
          }
        }
      }
    }
  };

  // Keep the SDK's guarded context as a backing object even when it freezes its methods.
  const wrapped = new Proxy({} as MiniContext, {
    get(_target, key) {
      if (key === 'font') return font;
      if (key === 'fillText') return draw;
      if (key === 'save')
        return () => {
          context.save();
          fonts.push(font);
        };
      if (key === 'restore')
        return () => {
          context.restore();
          font = fonts.pop() ?? font;
        };
      const value = Reflect.get(context, key);
      return typeof value === 'function' ? value.bind(context) : value;
    },
    set(_target, key, value) {
      if (key !== 'font') return Reflect.set(context, key, value);
      font = value as string;
      return true;
    },
  });
  return { width: source.width, height: source.height, getContext: () => wrapped };
}
