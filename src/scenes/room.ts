/** 02: the impossible room, lit entirely by two baked suns. */
import * as THREE from "three";
import { ease, lerp, span, T } from "@/lib/timeline";
import { COLOR, lightmapped, raw } from "@/engine/materials";
import { lens, stage, type Build, type Room } from "@/engine/room";

export async function createRoom({ assets }: Build): Promise<Room> {
  const [model, am, pm] = await Promise.all([assets.model("room"), assets.texture("room_am"), assets.texture("room_pm")]);
  const { scene, camera, backdrop } = stage("#E9ECE8", 52);
  const { material, light } = lightmapped(am, pm);
  // one Blender mesh with several materials arrives as several parts
  for (const geometry of Object.values(model)) scene.add(new THREE.Mesh(geometry, material));
  const morning = raw("#E9ECE8");
  const evening = raw(COLOR.warm);

  return {
    scene, camera, alive: false,
    update({ p, aspect, calm, px, py }) {
      lens(camera, 52, aspect);
      const u = span(p, [T.enterRoom[0], T.wipe[1]]);
      const sunlight = ease(span(p, T.light));
      light.value = sunlight;
      backdrop.color.lerpColors(morning, evening, sunlight);
      const par = calm ? 0 : 1;
      camera.position.set(
        lerp(1.2, -2.4, ease(u)) + Math.sin(u * Math.PI) * 2.2 + px * 0.9 * par,
        lerp(4.4, 7.2, ease(u)) - py * 0.6 * par,
        lerp(22, 1.5, u),
      );
      camera.lookAt(lerp(-0.5, 0.8, u), lerp(5.2, 6.4, u), -16);
    },
  };
}
