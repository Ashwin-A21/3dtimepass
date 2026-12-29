import * as THREE from "three";
import { createBackdrop } from "./materials";
import type { Assets } from "./assets";

export interface Tick {
  p: number;
  t: number;
  dt: number;
  aspect: number;
  calm: boolean;
  px: number;
  py: number;
}

export interface Room {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  aperture?: THREE.Mesh;
  /** true while something moves without input, so frames keep being drawn */
  alive: boolean;
  update(c: Tick): void;
}

export interface Build {
  assets: Assets;
  mobile: boolean;
}

export function stage(color: string, fov: number) {
  const scene = new THREE.Scene();
  const backdrop = createBackdrop(color);
  scene.add(backdrop.mesh);
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 200);
  return { scene, camera, backdrop };
}

/** Narrow screens need a wider lens to keep the same composition. */
export function lens(camera: THREE.PerspectiveCamera, fov: number, aspect: number) {
  const narrow = aspect < 1;
  camera.aspect = aspect;
  camera.fov = narrow ? 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) / Math.pow(aspect, 0.72))) : fov;
  camera.updateProjectionMatrix();
  return narrow;
}
