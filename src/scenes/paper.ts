/** 04: sheets curl, fold and part to uncover the frame behind them. */
import * as THREE from "three";
import { ease, easeInOut, lerp, span, T } from "@/lib/timeline";
import { COLOR, createAperture, matcap, paperShading } from "@/engine/materials";
import { lens, stage, type Build, type Room } from "@/engine/room";

// sheet, x, y, z, tilt, exit direction, tint
const SHEETS: [number, number, number, number, number, number, string][] = [
  [0, -3.4, 0.4, 2.0, 0.14, -1, COLOR.white], [1, 0.4, -0.5, 0.6, -0.08, 1, COLOR.white],
  [2, 3.9, 0.7, 1.4, 0.1, 1, "#F6DCCB"], [1, -1.6, -1.2, -2.0, -0.2, -1, "#DDD6EA"],
  [2, 2.0, 1.4, -3.2, 0.24, 1, "#DCE3D2"], [0, -5.6, -0.6, -3.6, -0.12, -1, COLOR.white],
  [0, 5.8, -1.0, -4.0, -0.18, 1, COLOR.white],
];

export async function createPaper({ assets }: Build): Promise<Room> {
  const [paper, objects, matte, porcelain] = await Promise.all([
    assets.model("paper"), assets.model("objects"), assets.texture("mc_paper"), assets.texture("mc_porcelain"),
  ]);
  const { scene, camera } = stage("#EDE7DC", 36);
  const sheets = SHEETS.map(([k, x, y, z, tilt, dir, tint]) => {
    const mesh = new THREE.Mesh(paper[`sheet${k}`], paperShading(matcap(matte, tint, { side: THREE.DoubleSide })));
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, x, y, z, tilt, dir };
  });
  const frame = new THREE.Mesh(objects.frame, matcap(porcelain, COLOR.white, { vertexColors: true }));
  frame.position.z = -10;
  const aperture = createAperture(new THREE.PlaneGeometry(7.36, 4.96));
  aperture.position.z = -10;
  scene.add(frame, aperture);

  return {
    scene, camera, aperture, alive: false,
    update({ p, aspect, calm, px, py }) {
      const narrow = lens(camera, 36, aspect);
      const u = span(p, [T.page[0], T.enterFrames[0]]);
      const enter = span(p, T.enterFrames);
      const open = easeInOut(span(p, [0.6, 0.7]));
      sheets.forEach(({ mesh, x, y, z, tilt, dir }, i) => {
        const unroll = 1 - ease(span(u, [0.3 + i * 0.04, 0.75 + i * 0.035]));
        const close = ease(span(p, [0.6 + i * 0.006, 0.675 + i * 0.006]));
        mesh.morphTargetInfluences![0] = unroll * 0.95; // curl
        mesh.morphTargetInfluences![1] = close; // fold
        mesh.position.set(x + dir * open * (8 + i * 0.5), y + (u - 0.5) * (i % 2 ? 1.1 : -1.1), z);
        mesh.rotation.set(close * 0.3 * (i % 2 ? 1 : -1), dir * (open * 1.1 + (1 - ease(u)) * 0.5), tilt * (1 - open * 0.5));
      });
      const par = calm ? 0 : 1 - ease(enter);
      const z = enter > 0 ? lerp(narrow ? 13 : 9, -9.2, easeInOut(enter)) : lerp(narrow ? 24 : 17, narrow ? 13 : 9, ease(span(p, [T.page[0], T.enterFrames[0]])));
      camera.position.set(px * 0.7 * par, -py * 0.45 * par, z);
      camera.lookAt(0, 0, z - 10);
    },
  };
}
