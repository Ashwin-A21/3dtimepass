/** The two physical wipes, drawn on top of a room: never two rooms at once. */
import * as THREE from "three";
import { easeInOut } from "@/lib/timeline";
import { COLOR, matcap } from "./materials";
import type { Assets } from "./assets";

const CURL = /* glsl */ `
  uniform float uFold, uAspect;
  const vec2 DIR = vec2(0.983, 0.183);
  const float R = 0.26;`;

export async function createOverlays(assets: Assets) {
  const porcelain = await assets.texture("mc_porcelain");
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -20, 20);
  camera.position.z = 8;
  const uniforms = { uFold: { value: 2 }, uAspect: { value: 1 } };

  // B: a sheet that rolls across the view, and rolls away again
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2, 160, 48),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        ${CURL}
        varying float vAngle; varying vec2 vP;
        void main(){
          vec2 q = position.xy * vec2(uAspect, 1.06);
          vec2 dir = DIR; vec2 side = vec2(-dir.y, dir.x);
          float s = dot(q, dir), v = dot(q, side);
          float d = uFold - s;
          float z = 0.0; vAngle = 0.0;
          if (d > 0.0){
            float a = d / R;
            if (a < 3.14159){ s = uFold - R * sin(a); z = R * (1.0 - cos(a)); vAngle = a; }
            else { s = uFold + (a - 3.14159) * R; z = 2.0 * R; vAngle = 3.14159; }
          }
          vec2 p = dir * s + side * v;
          vP = q;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, z, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vAngle; varying vec2 vP;
        void main(){
          float turn = sin(vAngle);
          vec3 col = vec3(0.945, 0.925, 0.882);
          col *= 1.0 - turn * 0.17 + smoothstep(2.0, 3.1, vAngle) * 0.025;
          col += pow(max(cos(vAngle - 0.7), 0.0), 8.0) * 0.045;
          col += (fract(sin(dot(floor(vP * 420.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.028;
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  sheet.frustumCulled = false;
  // its shadow on the room it is lifting off
  const shade = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uAspect; varying vec2 vQ;
        void main(){ vQ = position.xy * vec2(uAspect, 1.06); gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uFold; varying vec2 vQ;
        void main(){
          float s = dot(vQ, vec2(0.983, 0.183));
          float a = smoothstep(uFold - 0.75, uFold - 0.2, s) * (1.0 - step(uFold, s));
          gl_FragColor = vec4(0.3, 0.25, 0.2, a * 0.22);
        }`,
    }),
  );
  shade.frustumCulled = false;
  shade.renderOrder = -1;
  const page = new THREE.Scene();
  page.add(shade, sheet);

  // D: a porcelain body large enough to fill the lens as it passes
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64), matcap(porcelain));
  const wipe = new THREE.Scene();
  wipe.add(body);

  return {
    camera,
    scene(kind: "page" | "wipe", t: number, aspect: number) {
      camera.left = -aspect;
      camera.right = aspect;
      camera.updateProjectionMatrix();
      if (kind === "page") {
        const reach = aspect * 0.983 + 0.25;
        const half = t < 0.5 ? easeInOut(t * 2) : easeInOut((1 - t) * 2);
        uniforms.uAspect.value = aspect;
        // from fully rolled away (+) to flat and covering (-) and back
        uniforms.uFold.value = reach + 0.5 - half * (reach * 2 + 0.6);
        return page;
      }
      const radius = Math.hypot(aspect, 1) * 1.08;
      // eases through the middle so the covered beat is brief
      const x = (0.5 - t) * 2;
      body.position.set(Math.sign(x) * Math.pow(Math.abs(x), 1.35) * (aspect + radius), Math.sin(t * Math.PI) * 0.06, 0);
      body.scale.set(radius, radius, 1);
      body.rotation.z = t * 0.8;
      return wipe;
    },
  };
}
export type Overlays = Awaited<ReturnType<typeof createOverlays>>;
