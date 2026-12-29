/** Small cached loaders. Nothing is fetched until a room asks for it. */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";

export type Meshes = Record<string, THREE.BufferGeometry>;

export function createAssets() {
  const draco = new DRACOLoader().setDecoderPath("/draco/");
  const gltf = new GLTFLoader().setDRACOLoader(draco);
  const textures = new Map<string, Promise<THREE.Texture>>();
  const models = new Map<string, Promise<Meshes>>();
  const owned: { dispose(): void }[] = [];

  return {
    texture(name: string) {
      let entry = textures.get(name);
      if (!entry) {
        entry = new THREE.TextureLoader().loadAsync(`/tex/${name}.webp`).then((t) => {
          // Blender already produced display colours: pass them through untouched.
          t.colorSpace = THREE.NoColorSpace;
          owned.push(t);
          return t;
        });
        textures.set(name, entry);
      }
      return entry;
    },
    model(name: string) {
      let entry = models.get(name);
      if (!entry) {
        entry = gltf.loadAsync(`/models/${name}.glb`).then((file) => {
          const out: Meshes = {};
          file.scene.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (!mesh.isMesh) return;
            out[mesh.name] = mesh.geometry;
            owned.push(mesh.geometry);
            (mesh.material as THREE.Material).dispose();
          });
          return out;
        });
        models.set(name, entry);
      }
      return entry;
    },
    dispose() {
      owned.forEach((o) => o.dispose());
      draco.dispose();
    },
  };
}
export type Assets = ReturnType<typeof createAssets>;
