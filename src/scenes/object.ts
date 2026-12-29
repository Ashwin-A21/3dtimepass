/** 01: a porcelain sculpture that unwinds into the doorway to the next room. */
import * as THREE from "three";
import { easeInOut, ease, lerp, span, T } from "@/lib/timeline";
import { COLOR, createAperture, createShadow, fadingOcclusion, matcap } from "@/engine/materials";
import { lens, stage, type Build, type Room } from "@/engine/room";

export async function createObject({ assets }: Build): Promise<Room> {
  const [ribbon, objects, porcelain, satin, shadowMap] = await Promise.all([
    assets.model("ribbon"), assets.model("objects"), assets.texture("mc_porcelain"), assets.texture("mc_satin"), assets.texture("shadow"),
  ]);
  const { scene, camera } = stage(COLOR.ivory, 32);
  const glaze = matcap(porcelain, COLOR.white, { vertexColors: true, side: THREE.DoubleSide });
  const occlusion = fadingOcclusion(glaze);
  const sculpture = new THREE.Group();
  const band = new THREE.Mesh(ribbon.band, glaze);
  const loop = new THREE.Mesh(ribbon.loop, glaze);
  sculpture.add(band, loop);
  const beads = [
    [COLOR.peach, 0.42], [COLOR.sage, 0.26], [COLOR.lavender, 0.18],
  ].map(([tint, size], i) => {
    const bead = new THREE.Mesh(objects.ball, matcap(satin, tint as string, { vertexColors: true }));
    bead.userData = { size, phase: i * 2.1 };
    scene.add(bead);
    return bead;
  });
  const shadow = createShadow(shadowMap, 13);
  shadow.mesh.position.y = -3.6;
  const aperture = createAperture(new THREE.CircleGeometry(2.72, 72));
  scene.add(sculpture, shadow.mesh, aperture);

  let turn = 0;
  const look = new THREE.Vector3();
  const room: Room = {
    scene, camera, aperture, alive: true,
    update({ p, t, dt, aspect, calm, px, py }) {
      const narrow = lens(camera, 32, aspect);
      const morph = easeInOut(span(p, T.morph));
      const near = easeInOut(span(p, [0, T.morph[1]]));
      const pass = span(p, T.enterRoom);
      // the slow turn stops, and unwinds to face us, as the ring forms
      if (!calm && morph === 0) turn = (turn + dt * 0.16) % (Math.PI * 2);
      const facing = turn > Math.PI ? turn - Math.PI * 2 : turn;
      sculpture.rotation.set(Math.sin(t * 0.21) * 0.08 * (1 - morph), facing * (1 - morph), 0);
      sculpture.position.y = calm ? 0 : Math.sin(t * 0.5) * 0.1 * (1 - morph);
      occlusion.value = morph;
      band.morphTargetInfluences![0] = morph;
      loop.morphTargetInfluences![0] = morph;
      room.alive = !calm && morph < 1;

      beads.forEach((bead) => {
        const { size, phase } = bead.userData;
        const a = (calm ? 0 : t * 0.16) + phase;
        bead.position.set(Math.cos(a) * 4.1, Math.sin(a * 1.3) * 1.7, Math.sin(a) * 2.4);
        bead.scale.setScalar(size * (1 - morph));
      });
      shadow.strength.value = 1 - morph;

      const z = pass > 0 ? lerp(narrow ? 17 : 12.5, 0.4, Math.pow(pass, 1.4)) : lerp(narrow ? 21 : 18, narrow ? 17 : 12.5, near);
      const steady = 1 - ease(pass);
      camera.position.set(px * 0.55 * steady, -py * 0.35 * steady + (calm ? 0 : Math.sin(t * 0.17) * 0.12) * steady, z);
      // composed off-centre at rest, centred by the time we go through
      const aside = 1 - easeInOut(span(p, [0, 0.07]));
      look.set(narrow ? 0 : -2.5 * aside, narrow ? -1.6 * aside : -0.1 * aside, 0);
      camera.lookAt(look);
    },
  };
  return room;
}
