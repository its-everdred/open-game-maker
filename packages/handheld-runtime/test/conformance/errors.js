'use strict';

(async () => {
  const { canvas } = ogm;
  const ctx = canvas.getContext('2d');
  const atlas = await ogm.loadImage('assets/atlas-256.png');

  async function rejects(call, expectedError, message) {
    let caught;
    try {
      await call();
    } catch (error) {
      caught = error;
    }
    if (!(caught instanceof expectedError) || caught.message !== message) {
      throw new Error(`Expected ${expectedError.name}: ${message}, got ${caught}`);
    }
  }
  const unavailable = (call, api) => rejects(call, TypeError, `mini subset: ${api} is not available`);
  await unavailable(() => {
    ctx.filter = 'blur(2px)';
  }, 'CanvasRenderingContext2D.filter');
  await unavailable(() => ctx.arc(0, 0, 1, 0, 1), 'CanvasRenderingContext2D.arc');
  await unavailable(() => ctx.measureText('a'), 'CanvasRenderingContext2D.measureText');
  await unavailable(() => {
    ctx.imageSmoothingEnabled = true;
  }, 'CanvasRenderingContext2D.imageSmoothingEnabled');
  await unavailable(() => {
    ctx.globalCompositeOperation = 'copy';
  }, 'CanvasRenderingContext2D.globalCompositeOperation');
  await unavailable(() => canvas.getContext('webgl2'), "canvas.getContext('webgl2')");
  await unavailable(() => document.createElement('div'), 'document.createElement');
  await unavailable(() => new Image(), 'Image');
  await unavailable(() => createImageBitmap(atlas), 'createImageBitmap');
  await unavailable(() => {
    ctx.fillStyle = 'red';
  }, 'CanvasRenderingContext2D.fillStyle');
  await rejects(
    () => ctx.translate(0.5, 0),
    TypeError,
    'mini subset: translate requires integer coordinates or scales',
  );
  await rejects(
    () => ctx.drawImage(atlas, 0, 0, 255, 256),
    TypeError,
    'mini subset: drawImage destination size requires nonzero integer multiples of the source size',
  );
  await rejects(() => ctx.fillText('a', 0, 0), TypeError, 'mini subset: fillText() needs a registered bitmap font');
  await rejects(
    () => ogm.loadImage('../atlas.png'),
    TypeError,
    'mini subset: loadImage requires a bundle-relative PNG path',
  );
  await rejects(
    () => ogm.loadImage('assets/too-wide.png'),
    RangeError,
    'mini subset: loadImage assets/too-wide.png is 513x1 and exceeds 512 px',
  );
  await rejects(
    () => ogm.loadImage('assets/not-png.png'),
    TypeError,
    'mini subset: loadImage assets/not-png.png must contain a PNG image',
  );
  await rejects(
    () => ogm.loadImage('assets/missing.png'),
    Error,
    'mini subset: loadImage assets/missing.png failed with HTTP 404',
  );

  ctx.fillStyle = '#fff';
  ctx.fillRect(157, 117, 6, 6);
  atlas.close();
})();
