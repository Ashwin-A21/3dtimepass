/** 06: the pieces come home; the ring winds itself back into the sculpture. */
import * as THREE from "three";
import { ease, easeInOut, lerp, span, T } from "@/lib/timeline";
import { COLOR, createShadow, fadingOcclusion, glass, matcap } from "@/engine/materials";
import { lens, stage, type Build, type Room } from "@/engine/room";

export async function createFinal({ assets }: Build): Promise<Room> {
  const [ribbon, objects, porcelain, satin, stone, metal, shadowMap] = await Promise.all([
    assets.model("ribbon"), assets.model("objects"), assets.texture("mc_porcelain"), assets.texture("mc_satin"),
    assets.texture("mc_stone"), assets.texture("mc_metal"), assets.texture("shadow"),
  ]);
  const { scene, camera } = stage(COLOR.ivory, 36);
  const ao = { vertexColors: true };
  const glaze = matcap(porcelain, COLOR.white, { ...ao, side: THREE.DoubleSide });
  const occlusion = fadingOcclusion(glaze);
  const sculpture = new THREE.Group();
  const band = new THREE.Mesh(ribbon.band, glaze);
  const loop = new THREE.Mesh(ribbon.loop, glaze);
  sculpture.add(band, loop);
  sculpture.position.set(0, 0.6, -0.5);
  sculpture.scale.setScalar(0.74);
  scene.add(sculpture);

  // [geometry, material, rest position, size]
  const parts: [string, THREE.Material, [number, number, number], number][] = [
    ["plinth", matcap(stone, COLOR.white, ao), [0, -4.3, -0.5], 1.7],
    ["frame", matcap(porcelain, COLOR.white, ao), [0, 0.5, -3.4], 1.08],
    ["stair", matcap(porcelain, COLOR.white, ao), [-6.6, -0.8, -2.5], 0.72],
    ["arch", matcap(satin, COLOR.sage, ao), [5.4, -2.6, -0.5], 1.15],
    ["ball", matcap(satin, COLOR.peach, ao), [3.3, -3.45, 2], 0.75],
    ["stack", matcap(satin, COLOR.lavender, ao), [7.3, -2.9, -2.5], 1.05],
    ["ball", glass(metal, "#E3E6E6", 0.05), [-3.4, -3.35, 2.4], 0.85],
    ["torus", matcap(metal, COLOR.white, ao), [-5.4, 3.4, -4], 0.8],
  ];
  const pieces = parts.map(([shape, material, rest, size], i) => {
    const mesh = new THREE.Mesh(objects[shape], material);
    if (shape === "plinth") mesh.scale.set(size, 2.1, size);
    else mesh.scale.setScalar(size);
    scene.add(mesh);
    const a = i * 2.4;
    const from = new THREE.Vector3(rest[0] + Math.cos(a) * 9, rest[1] + Math.sin(a) * 6 + 3, rest[2] - 6);
    return { mesh, from, rest: new THREE.Vector3(...rest), spin: (i % 2 ? 1 : -1) * (0.8 + (i % 3) * 0.5), shape };
  });
  const shadow = createShadow(shadowMap, 24);
  shadow.mesh.position.set(0, -4.32, 0);
  scene.add(shadow.mesh);

  return {
    scene, camera, alive: true,
    update({ p, t, aspect, calm, px, py }) {
      const narrow = lens(camera, 36, aspect);
      const u = span(p, [T.enterFinal[0], 0.985]);
      const morph = 1 - easeInOut(span(u, [0.12, 0.72]));
      occlusion.value = morph;
      band.morphTargetInfluences![0] = loop.morphTargetInfluences![0] = morph;
      sculpture.rotation.y = calm ? 0.2 : (1 - morph) * Math.sin(t * 0.18) * 0.9;
      pieces.forEach((piece, i) => {
        const k = easeInOut(span(u, [0.05 + i * 0.04, 0.6 + i * 0.045]));
        piece.mesh.position.lerpVectors(piece.from, piece.rest, k);
        piece.mesh.rotation.set((1 - k) * piece.spin, (1 - k) * piece.spin * 1.6 + (piece.shape === "torus" && !calm ? t * 0.2 : 0), 0);
      });
      shadow.strength.value = ease(span(u, [0.5, 0.9]));
      const back = easeInOut(span(u, [0, 0.9]));
      const par = calm ? 0 : 1;
      camera.position.set(px * 0.8 * par, lerp(0.6, 1.4, back) - py * 0.5 * par, lerp(9, narrow ? 27 : 23, back));
      camera.lookAt(0, lerp(0.4, narrow ? -3.2 : -2.0, back), 0);
      (this as Room).alive = !calm;
    },
  };
}
