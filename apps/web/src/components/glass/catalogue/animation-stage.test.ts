import * as THREE from 'three';
import { expect, it } from 'vitest';
import { assertCompatibleClip, resourceResolver } from './animation-stage';

it('resolves declared glTF buffers while blocking other network resources', () => {
  const resolve = resourceResolver('/api/catalog/assets/ship/media/source', undefined, [
    { path: 'ship.bin', url: '/api/catalog/assets/ship/media/source-file-0' },
  ]);
  expect(resolve('/api/catalog/assets/ship/media/ship.bin')).toBe('/api/catalog/assets/ship/media/source-file-0');
  expect(resolve('https://example.com/private.bin')).toBe('/api/catalog/unavailable-resource');
});

it('rejects a clip when the hero rig lacks a named animation node', () => {
  const hero = new THREE.Group();
  const bone = new THREE.Bone();
  bone.name = 'hand';
  hero.add(bone);
  const compatible = new THREE.AnimationClip('wave', 1, [
    new THREE.NumberKeyframeTrack('hand.position[x]', [0, 1], [0, 1]),
  ]);
  const incompatible = new THREE.AnimationClip('wave', 1, [
    new THREE.NumberKeyframeTrack('foot.position[x]', [0, 1], [0, 1]),
  ]);
  const missingBone = new THREE.AnimationClip('wave', 1, [
    new THREE.NumberKeyframeTrack('.bones[foot].position[x]', [0, 1], [0, 1]),
  ]);
  expect(() => assertCompatibleClip(hero, compatible)).not.toThrow();
  expect(() => assertCompatibleClip(hero, incompatible)).toThrow('foot');
  expect(() => assertCompatibleClip(hero, missingBone)).toThrow('foot');
});
