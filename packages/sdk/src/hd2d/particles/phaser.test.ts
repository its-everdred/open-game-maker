import type Phaser from 'phaser';
import { describe, expect, it, vi } from 'vitest';

import { createParticles } from './create.js';

vi.mock('./textures.js', () => ({
  LEAF_SIZE: 3,
  MOTE_SIZE: 16,
  leafCanvas: () => ({}),
  moteCanvas: () => ({}),
}));

function sceneWithZoom(zoom: number) {
  const images: { scale: number; visible: boolean }[] = [];
  const scene = {
    cameras: { main: { zoom, worldView: { x: 0, y: 0, width: 1000, height: 900 } } },
    textures: { addCanvas: () => ({ setFilter() {} }), remove() {} },
    add: {
      layer: () => ({
        setDepth() {},
        add() {},
        destroy() {},
      }),
    },
    make: {
      image: () => {
        const image = {
          scale: 0,
          visible: false,
          setBlendMode() {
            return this;
          },
          setVisible(value: boolean) {
            this.visible = value;
            return this;
          },
          setAlpha() {
            return this;
          },
          setTint() {
            return this;
          },
          setRotation() {
            return this;
          },
          setScale(value: number) {
            this.scale = value;
            return this;
          },
          setPosition() {
            return this;
          },
        };
        images.push(image);
        return image;
      },
    },
  };
  return { scene: scene as unknown as Phaser.Scene, camera: scene.cameras.main, images };
}

describe('Phaser particles', () => {
  it.each([
    { scale: 64, zoom: 0.75 },
    { scale: 64, zoom: 1.5 },
    { scale: 8, zoom: 3 },
  ])('keeps leaf pixels visible and whole at scale $scale and zoom $zoom', ({ scale, zoom }) => {
    const { scene, images } = sceneWithZoom(zoom);
    const particles = createParticles({ phaser: { scene, scale } });
    particles.emit('forest-leaves', { at: [0, 0, 0] });
    particles.update(0);

    const visible = images.filter((image) => image.visible);
    expect(visible.length).toBeGreaterThan(0);
    expect(visible.length).toBe(particles.drawn);
    for (const image of visible) {
      const screenTexelSize = image.scale * zoom;
      expect(screenTexelSize).toBeGreaterThanOrEqual(1);
      expect(screenTexelSize).toBeCloseTo(Math.round(screenTexelSize));
    }
    particles.dispose();
  });

  it('keeps existing leaves visible when the camera zoom changes', () => {
    const { scene, camera, images } = sceneWithZoom(1);
    const particles = createParticles({ phaser: { scene, scale: 8 } });
    particles.emit('forest-leaves', { at: [0, 0, 0] });
    particles.update(0);
    const first = images[0]!;
    expect(first.scale).toBeGreaterThan(0);

    camera.zoom = 3;
    particles.update(16);
    expect(images[0]).toBe(first);
    expect(first.visible).toBe(true);
    expect(first.scale * camera.zoom).toBeCloseTo(1);
    particles.dispose();
  });
});
