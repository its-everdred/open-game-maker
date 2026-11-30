import * as THREE from 'three';
import { expect, it } from 'vitest';
import { assertCompatibleClip } from './animation-stage';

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
