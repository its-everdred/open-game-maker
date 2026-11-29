import sharp from 'sharp';

export type Box = { x: number; y: number; w: number; h: number };
export type Shape = 'circle' | 'capsule';
type Pixels = { data: Buffer; width: number; height: number };

async function load(path: string): Promise<Pixels> {
  const { data, info } = await sharp(path)
    .flatten({ background: '#000' })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

function sample(im: Pixels, x: number, y: number): number {
  const ix = Math.round(x),
    iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= im.width || iy >= im.height) throw new Error('profile sample exceeds image bounds');
  return im.data[iy * im.width + ix]!;
}

function boundary(box: Box, shape: Shape, angle: number): [number, number, number, number] {
  const dx = Math.sin(angle),
    dy = -Math.cos(angle);
  const radius = Math.min(box.w, box.h) / 2;
  const cx = box.x + box.w / 2,
    cy = box.y + box.h / 2;
  if (shape === 'circle') return [cx + radius * dx, cy + radius * dy, dx, dy];
  // A capsule is the union of a rectangle and two semicircles.
  const horizontal = box.w >= box.h;
  const halfStraight = Math.abs(box.w - box.h) / 2;
  return [
    cx + (horizontal ? Math.sign(dx) * halfStraight : 0) + radius * dx,
    cy + (horizontal ? 0 : Math.sign(dy) * halfStraight) + radius * dy,
    dx,
    dy,
  ];
}

function rim(im: Pixels, box: Box, shape: Shape) {
  const cx = box.x + box.w / 2,
    cy = box.y + box.h / 2,
    r = Math.min(box.w, box.h) / 2;
  const fill = [0.6, 2.5, 4, 5.5]
    .map((a) => sample(im, cx + r * 0.5 * Math.cos(a), cy + r * 0.5 * Math.sin(a)))
    .sort((a, b) => a - b)[1]!;
  const values = Array.from({ length: 24 }, (_, k) => {
    const [x, y, dx, dy] = boundary(box, shape, (2 * Math.PI * k) / 24);
    return (
      Math.max(...[-0.1, -0.08, -0.06, -0.04, -0.02, 0, 0.02].map((f) => sample(im, x + r * f * dx, y + r * f * dy))) -
      fill
    );
  });
  return { fill, values, modulation: (Math.max(...values) - Math.min(...values)) / Math.max(Math.max(...values), 1) };
}

function correlation(a: number[], b: number[]) {
  const ma = a.reduce((s, x) => s + x, 0) / a.length,
    mb = b.reduce((s, x) => s + x, 0) / b.length;
  const numerator = a.reduce((s, x, i) => s + (x - ma) * (b[i]! - mb), 0);
  const den = Math.sqrt(a.reduce((s, x) => s + (x - ma) ** 2, 0) * b.reduce((s, x) => s + (x - mb) ** 2, 0));
  return den === 0 ? (a.every((x, i) => x === b[i]) ? 1 : 0) : numerator / den;
}

export function compareRims(
  reference: { values: number[]; modulation: number },
  render: { values: number[]; modulation: number },
) {
  const rimCorrelation = correlation(reference.values, render.values);
  const modulationGap = Math.abs(reference.modulation - render.modulation);
  return { rimCorrelation, modulationGap, ok: rimCorrelation >= 0.8 && modulationGap <= 0.25 };
}

export async function profile(ref: string, candidate: string, shape: Shape, refBox: Box, candBox: Box) {
  const [a, b] = await Promise.all([load(ref), load(candidate)]);
  for (const [im, box] of [
    [a, refBox],
    [b, candBox],
  ] as const) {
    if (
      ![box.x, box.y, box.w, box.h].every(Number.isFinite) ||
      box.w < 8 ||
      box.h < 8 ||
      box.x < 0 ||
      box.y < 0 ||
      box.x + box.w >= im.width ||
      box.y + box.h >= im.height
    )
      throw new Error('profile box must fit inside the image and be at least 8 pixels wide and high');
    if (shape === 'circle' && Math.abs(box.w - box.h) > 1) throw new Error('circle box must be square');
  }
  const reference = rim(a, refBox, shape),
    render = rim(b, candBox, shape);
  const gate = compareRims(reference, render);
  const axis = (im: Pixels, box: Box, column: boolean) =>
    Array.from({ length: 101 }, (_, i) =>
      sample(im, box.x + box.w * (column ? 0.5 : i / 100), box.y + box.h * (column ? i / 100 : 0.5)),
    );
  const compareAxis = (column: boolean) => {
    const refValues = axis(a, refBox, column),
      renderValues = axis(b, candBox, column);
    const gaps = refValues.map((value, i) => renderValues[i]! - value);
    const index = gaps.reduce((best, value, i) => (Math.abs(value) > Math.abs(gaps[best]!) ? i : best), 0);
    return { reference: refValues, render: renderValues, largestGap: gaps[index], position: index / 100 };
  };
  const windows = Array.from({ length: 24 }, (_, k) => {
    const angle = (2 * Math.PI * k) / 24;
    const [ax, ay] = boundary(refBox, shape, angle),
      [bx, by] = boundary(candBox, shape, angle);
    const av: number[] = [],
      bv: number[] = [];
    for (let y = -3; y <= 3; y++)
      for (let x = -3; x <= 3; x++) {
        av.push(sample(a, ax + (x * refBox.w) / 100, ay + (y * refBox.h) / 100));
        bv.push(sample(b, bx + (x * candBox.w) / 100, by + (y * candBox.h) / 100));
      }
    const ma = av.reduce((s, v) => s + v, 0) / av.length,
      mb = bv.reduce((s, v) => s + v, 0) / bv.length;
    const va = av.reduce((s, v) => s + (v - ma) ** 2, 0) / av.length;
    const vb = bv.reduce((s, v) => s + (v - mb) ** 2, 0) / bv.length;
    const cov = av.reduce((s, v, i) => s + (v - ma) * (bv[i]! - mb), 0) / av.length;
    return ((2 * ma * mb + 6.5025) * (2 * cov + 58.5225)) / ((ma * ma + mb * mb + 6.5025) * (va + vb + 58.5225));
  });
  return {
    reference,
    render,
    ...gate,
    column: compareAxis(true),
    row: compareAxis(false),
    edgeBandSsim: windows.reduce((s, value) => s + value, 0) / windows.length,
  };
}
