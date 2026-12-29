/** 05: a run of frames, each opening onto its own small composition. */
import * as THREE from "three";
import { ease, lerp, span, T } from "@/lib/timeline";
import { COLOR, createAperture, createShadow, glass, matcap, raw } from "@/engine/materials";
import { lens, stage, type Build, type Room } from "@/engine/room";

const GAP = 11;
const COUNT = 6;
const AIR = [COLOR.ivory, "#DCD6E8", "#DDE4D4", "#F0DACB", "#E6E1D7", "#F2EEE6"];

export async function createFrames({ assets }: Build): Promise<Room> {
  const [objects, porcelain, satin, stone, metal, shadowMap] = await Promise.all([
    assets.model("objects"), assets.texture("mc_porcelain"), assets.texture("mc_satin"),
    assets.texture("mc_stone"), assets.texture("mc_metal"), assets.texture("shadow"),
  ]);
  const { scene, camera, backdrop } = stage(COLOR.ivory, 40);
  const fog = new THREE.Fog(0xffffff, 16, 52);
  scene.fog = fog;
  const ao = { vertexColors: true };
  const glaze = matcap(porcelain, COLOR.white, ao);
  const tones = [glaze, matcap(satin, COLOR.lavender, ao), matcap(satin, COLOR.sage, ao), matcap(satin, COLOR.peach, ao), matcap(stone, COLOR.white, ao), glaze];
  const frames = Array.from({ length: COUNT }, (_, i) => {
    const mesh = new THREE.Mesh(objects.frame, tones[i]);
    mesh.position.z = -i * GAP;
    scene.add(mesh);
    return mesh;
  });

  const clear = glass(metal, "#E3E6E6", 0.12);
  const chrome = matcap(metal, COLOR.white, ao);
  // one composition per bay: [geometry, material, x, y, z within the bay, size]
  const bays: [string, THREE.Material, number, number, number, number][][] = [
    [["arch", glaze, -2.3, -0.9, -0.4, 0.85], ["ball", clear, 2.3, 0.6, 0, 0.9]],
    [["stack", tones[1], 2.4, -0.4, 0, 1.1], ["ball", glaze, -2.5, 1.1, -2, 0.55], ["torus", chrome, -2.0, -1.3, 1, 0.6]],
    [["knot", tones[2], -2.3, 0.3, 0, 0.95], ["pebble", tones[4], 2.3, -1.2, 0.5, 0.9]],
    [["stair", glaze, 2.9, -0.2, -1, 0.42], ["ball", tones[3], -2.3, -1.0, 0, 0.8]],
    [["torus", glaze, -2.2, 0.4, 0, 1.0], ["ball", clear, 2.0, -0.6, 1, 1.0], ["ball", chrome, 1.4, 1.4, -2, 0.35]],
  ];
  const floats: { mesh: THREE.Mesh; y: number; phase: number }[] = [];
  bays.forEach((bay, b) => {
    bay.forEach(([shape, material, x, y, z, size], n) => {
      const mesh = new THREE.Mesh(objects[shape], material);
      mesh.position.set(x, y, -b * GAP - GAP / 2 + z);
      mesh.scale.setScalar(size);
      scene.add(mesh);
      floats.push({ mesh, y, phase: b * 2 + n });
    });
    const shadow = createShadow(shadowMap, 9);
    shadow.strength.value = 0.5;
    shadow.mesh.position.set(0, -2.9, -b * GAP - GAP / 2);
    scene.add(shadow.mesh);
  });

  const last = -(COUNT - 1) * GAP;
  const aperture = createAperture(new THREE.PlaneGeometry(7.36, 4.96));
  aperture.position.z = last;
  scene.add(aperture);
  const colors = AIR.map(raw);

  return {
    scene, camera, aperture, alive: false,
    update({ p, t, aspect, calm, px, py }) {
      const narrow = lens(camera, 40, aspect);
      const u = span(p, [T.enterFrames[0], T.enterFinal[1]]);
      const start = narrow ? 16 : 12;
      const z = lerp(start, last + 0.9, lerp(u, ease(u), 0.4));
      const par = calm ? 0 : 1 - ease(span(p, T.enterFinal));
      camera.position.set((Math.sin(u * Math.PI * 4) * 0.7 + px * 0.6) * par, -py * 0.4 * par, z);
      camera.lookAt(0, 0, z - 14);
      frames.forEach((f, i) => {
        // each frame squares up as the camera reaches it
        const away = THREE.MathUtils.clamp((z - f.position.z - 6) / 30, 0, 1);
        f.rotation.z = away * 0.55 * (i % 2 ? 1 : -1) * (i === COUNT - 1 ? 0.4 : 1);
      });
      aperture.rotation.z = frames[COUNT - 1].rotation.z;
      const at = THREE.MathUtils.clamp((start - z) / GAP, 0, COUNT - 1);
      const i = Math.min(COUNT - 2, Math.floor(at));
      backdrop.color.lerpColors(colors[i], colors[i + 1], ease(at - i));
      fog.color.copy(backdrop.color);
      for (const f of floats) {
        f.mesh.position.y = f.y + (calm ? 0 : Math.sin(t * 0.4 + f.phase) * 0.12);
        f.mesh.rotation.y = f.phase + u * 4;
      }
      (this as Room).alive = !calm;
    },
  };
}
