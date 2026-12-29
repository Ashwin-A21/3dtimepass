/** Loads rooms just ahead of the visitor and draws what the timeline asks for. */
import * as THREE from "three";
import { planAt, type RoomId } from "@/lib/timeline";
import { state } from "@/lib/state";
import { createAssets } from "./assets";
import { createOverlays, type Overlays } from "./overlays";
import type { Build, Room, Tick } from "./room";
import { createObject } from "@/scenes/object";
import { createRoom } from "@/scenes/room";
import { createGarden } from "@/scenes/garden";
import { createPaper } from "@/scenes/paper";
import { createFrames } from "@/scenes/frames";
import { createFinal } from "@/scenes/final";

const FACTORY: Record<RoomId, (b: Build) => Promise<Room>> = {
  object: createObject, room: createRoom, garden: createGarden, paper: createPaper, frames: createFrames, final: createFinal,
};

export function createEngine(gl: THREE.WebGLRenderer, opts: { calm: boolean; mobile: boolean; wake: () => void }) {
  const assets = createAssets();
  const rooms = new Map<RoomId, Room>();
  const pending = new Map<RoomId, Promise<void>>();
  let overlays: Overlays | null = null;
  let disposed = false;
  let drawn: Room | null = null;

  gl.outputColorSpace = THREE.LinearSRGBColorSpace;
  gl.toneMapping = THREE.NoToneMapping;
  gl.autoClear = false;

  function ensure(id: RoomId) {
    let job = pending.get(id);
    if (!job) {
      job = FACTORY[id]({ assets, mobile: opts.mobile }).then(async (room) => {
        if (disposed) return;
        // compile shaders and upload textures before the room is ever on screen
        room.scene.traverse((o) => {
          const m = (o as THREE.Mesh).material as (THREE.Material & { matcap?: THREE.Texture; map?: THREE.Texture }) | undefined;
          const texture = m?.matcap ?? m?.map;
          if (texture) gl.initTexture(texture);
          (m?.userData.upload as THREE.Texture[] | undefined)?.forEach((t) => gl.initTexture(t));
        });
        room.update({ p: state.progress, t: 0, dt: 0, aspect: gl.domElement.width / gl.domElement.height, calm: opts.calm, px: 0, py: 0 });
        await gl.compileAsync(room.scene, room.camera);
        rooms.set(id, room);
        opts.wake();
      });
      job.catch(() => pending.delete(id));
      pending.set(id, job);
    }
    return job;
  }

  /** Stencil state is per material in three.js, so set it on the incoming room. */
  function clip(scene: THREE.Scene, on: boolean) {
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!m || !m.colorWrite) return; // apertures keep their own state
      m.stencilWrite = on;
      m.stencilFunc = on ? THREE.EqualStencilFunc : THREE.AlwaysStencilFunc;
      m.stencilRef = 1;
    });
  }

  return {
    async start() {
      const first = planAt(state.progress);
      await Promise.all([ensure(first.room), ensure("room"), createOverlays(assets).then((o) => (overlays = o))]);
    },

    /** Returns true if another frame is needed even without new input. */
    frame(dt: number): boolean {
      const p = state.progress;
      // whatever lies ahead (and behind) along the next stretch of scroll
      for (const q of [p, p + 0.08, p + 0.17, p - 0.08]) {
        const plan = planAt(q);
        void ensure(plan.room);
        if (plan.through) void ensure(plan.through);
      }
      const plan = planAt(p);
      const size = gl.getSize(new THREE.Vector2());
      const tick: Tick = { p, t: state.time, dt, aspect: size.x / size.y, calm: opts.calm, px: state.smooth.x, py: state.smooth.y };

      // a room still downloading: keep the last one rather than flash
      const room = rooms.get(plan.room) ?? drawn;
      if (!room) return true;
      drawn = room;
      const next = plan.through ? rooms.get(plan.through) : undefined;

      room.update(tick);
      if (room.aperture) room.aperture.visible = !!next;
      gl.clear(true, true, true);
      gl.render(room.scene, room.camera);
      if (next) {
        next.update(tick);
        if (next.aperture) next.aperture.visible = false;
        gl.clearDepth();
        clip(next.scene, true);
        gl.render(next.scene, next.camera);
        clip(next.scene, false);
      }
      if (plan.overlay && overlays && !opts.calm) {
        gl.clearDepth();
        gl.render(overlays.scene(plan.overlay, plan.t, tick.aspect), overlays.camera);
      }
      return room.alive || !!next?.alive || !rooms.has(plan.room);
    },

    dispose() {
      disposed = true;
      rooms.forEach((room) =>
        room.scene.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.geometry.dispose();
          (mesh.material as THREE.Material).dispose();
        }),
      );
      assets.dispose();
    },
  };
}
export type Engine = ReturnType<typeof createEngine>;
