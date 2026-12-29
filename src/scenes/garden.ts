/** 03: glass, glaze and satin metal drifting, each at its own pace. */
import * as THREE from "three";
import { ease, lerp, span, T } from "@/lib/timeline";
import { COLOR, createShadow, glass, matcap } from "@/engine/materials";
import { lens, stage, type Build, type Room } from "@/engine/room";

type Spec = [string, keyof typeof LOOK, number, number, number, number];
const LOOK = { clear: 0, frost: 0, rose: 0, glaze: 0, lavender: 0, sage: 0, peach: 0, metal: 0, stone: 0 };
// geometry, look, x, y, z, size  (the left third stays quiet for the title)
const SPECS: Spec[] = [
  ["ball", "clear", 2.4, 0.5, 2.0, 1.75], ["knot", "glaze", -0.9, 2.5, -0.5, 1.05], ["ball", "frost", 6.0, -1.6, -1.0, 1.3],
  ["pebble", "stone", 0.3, -2.3, 1.2, 0.95], ["torus", "metal", 5.2, 2.4, -2.0, 1.15], ["ball", "lavender", -2.6, -0.4, -4.5, 1.1],
  ["stack", "peach", 8.2, 0.6, -4.0, 1.2], ["ball", "rose", 3.8, -3.0, -2.5, 0.85], ["ball", "sage", 1.0, 3.4, -6.0, 0.9],
  ["ball", "metal", -0.2, 0.9, 3.5, 0.36], ["arch", "glaze", -6.4, 2.8, -8.0, 1.3], ["ball", "clear", -5.0, -3.2, -3.0, 0.75],
  ["ball", "peach", 7.4, 3.8, -7.0, 0.6], ["knot", "lavender", 8.8, -3.4, -8.0, 1.0],
];

export async function createGarden({ assets, mobile }: Build): Promise<Room> {
  const [objects, porcelain, satin, stone, metal, shadowMap] = await Promise.all([
    assets.model("objects"), assets.texture("mc_porcelain"), assets.texture("mc_satin"),
    assets.texture("mc_stone"), assets.texture("mc_metal"), assets.texture("shadow"),
  ]);
  const { scene, camera } = stage(COLOR.ivory, 34);
  const ao = { vertexColors: true };
  const looks: Record<keyof typeof LOOK, THREE.Material> = {
    clear: glass(metal, "#DCE3E2", 0), frost: glass(metal, "#E4E2EC", 0.42), rose: glass(metal, COLOR.peach, 0.2),
    glaze: matcap(porcelain, COLOR.white, ao), lavender: matcap(satin, COLOR.lavender, ao), sage: matcap(satin, COLOR.sage, ao),
    peach: matcap(satin, COLOR.peach, ao), metal: matcap(metal, COLOR.white, ao), stone: matcap(stone, COLOR.white, ao),
  };
  const items = SPECS.slice(0, mobile ? 10 : SPECS.length).map(([shape, look, x, y, z, size], i) => {
    const mesh = new THREE.Mesh(objects[shape], looks[look]);
    mesh.scale.setScalar(size);
    scene.add(mesh);
    const shadow = createShadow(shadowMap, size * 4.2);
    shadow.strength.value = 0.55;
    shadow.mesh.position.set(x, -5.2, z);
    scene.add(shadow.mesh);
    return { mesh, home: new THREE.Vector3(x, y, z), phase: i * 1.7, push: new THREE.Vector2() };
  });
  const ndc = new THREE.Vector3();

  return {
    scene, camera, alive: true,
    update({ p, t, dt, aspect, calm, px, py }) {
      const narrow = lens(camera, 34, aspect);
      const u = span(p, [T.wipe[0], T.page[1]]);
      const par = calm ? 0 : 1;
      camera.position.set(lerp(-1.4, 1.6, ease(u)) + px * 0.5 * par, lerp(0.8, -0.2, u) - py * 0.35 * par, lerp(20, 15, u));
      camera.lookAt(narrow ? 2.2 : 0.4, narrow ? -1.8 : 0, 0);
      camera.updateMatrixWorld();
      const follow = Math.min(1, dt * 4);
      (this as Room).alive = !calm;
      for (const item of items) {
        const { mesh, home, phase, push } = item;
        // lean away from the cursor, in screen space
        ndc.copy(home).project(camera);
        const dx = ndc.x - px, dy = ndc.y + py;
        const force = calm ? 0 : Math.max(0, 1 - Math.hypot(dx * aspect, dy) / 0.75);
        push.x += (dx * force * 2.4 - push.x) * follow;
        push.y += (dy * force * 2.4 - push.y) * follow;
        const drift = calm ? 0 : t;
        mesh.position.set(
          home.x + Math.sin(drift * 0.23 + phase) * 0.22 + push.x,
          home.y + Math.sin(drift * 0.37 + phase * 1.9) * 0.28 + push.y + (u - 0.5) * (home.z + 4) * 0.2,
          home.z,
        );
        mesh.rotation.set(drift * 0.07 * Math.sin(phase) + push.y * 0.4, drift * 0.11 + phase + push.x * 0.4, 0);
      }
    },
  };
}
