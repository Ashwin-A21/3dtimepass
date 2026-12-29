/**
 * No lights, no environment maps, no post-processing. Surfaces are matcaps and
 * lightmaps computed in Blender, so a pixel costs about one texture read.
 */
import * as THREE from "three";

export const COLOR = {
  ivory: "#F5F2EB", chalk: "#FAF9F5", stone: "#DAD4C8", lavender: "#BBB1D1",
  sage: "#B7C2AA", peach: "#EBC5AD", white: "#FFFFFF", warm: "#F4E6D8",
};
/** hex -> raw components, with no colour-space conversion */
export const raw = (hex: string) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);

export function matcap(texture: THREE.Texture, tint = COLOR.white, opts: Partial<THREE.MeshMatcapMaterialParameters> = {}) {
  const m = new THREE.MeshMatcapMaterial({ matcap: texture, ...opts });
  m.color.copy(raw(tint)).multiplyScalar(1.07);
  return m;
}

export function glass(reflection: THREE.Texture, tint: string, frost: number) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uMap: { value: reflection }, uTint: { value: raw(tint) }, uFrost: { value: frost } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal; vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform vec3 uTint; uniform float uFrost;
      varying vec3 vN; varying vec3 vV;
      void main(){
        vec3 n = normalize(vN), v = normalize(vV);
        float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.0);
        vec3 room = texture2D(uMap, n.xy * 0.49 + 0.5).rgb;
        float glint = smoothstep(0.66, 0.96, dot(room, vec3(0.333)));
        vec3 col = mix(uTint, vec3(1.0), clamp(glint + rim * 0.25, 0.0, 1.0));
        col *= 1.0 - smoothstep(0.2, 0.55, rim) * (1.0 - smoothstep(0.75, 1.0, rim)) * 0.2;
        float alpha = mix(0.07, 0.72, rim) + glint * 0.75 + uFrost * (0.6 - n.y * 0.12);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.97));
      }`,
  });
}

/** Ambient occlusion baked for one shape would smudge its morphed shape: fade it out. */
export function fadingOcclusion(material: THREE.MeshMatcapMaterial) {
  const fade = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFade = fade;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uFade;")
      .replace("#include <color_fragment>", "diffuseColor.rgb *= mix(vColor.rgb, vec3(1.0), uFade);");
  };
  return fade;
}

/** Flat paper needs a little falloff across each sheet or it reads as a cut-out. */
export function paperShading(material: THREE.MeshMatcapMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSheet;")
      .replace("#include <fog_vertex>", "#include <fog_vertex>\nvSheet = transformed;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSheet;")
      .replace(
        "#include <opaque_fragment>",
        "float facing = abs(normalize(vNormal).z);\noutgoingLight *= mix(0.78, 1.0, facing * facing) * (0.93 + 0.07 * smoothstep(-2.2, 2.2, vSheet.y - vSheet.x * 0.6));\n#include <opaque_fragment>",
      );
  };
  return material;
}

/** The studio sweep behind everything: a flat colour with a faint falloff. */
export function createBackdrop(color: string) {
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { uColor: { value: raw(color) } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; varying vec2 vUv;
      void main(){
        vec2 d = (vUv - vec2(0.62, 0.66)) * vec2(1.0, 1.2);
        float light = 1.0 - smoothstep(0.1, 1.1, length(d));
        vec3 col = uColor * (0.955 + light * 0.05);
        col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 160.0;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, color: material.uniforms.uColor.value as THREE.Color };
}

/** Soft contact shadow baked in Blender, multiplied over whatever is beneath. */
export function createShadow(texture: THREE.Texture, size: number) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uMap: { value: texture }, uStrength: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform float uStrength; varying vec2 vUv;
      void main(){
        float edge = 1.0 - smoothstep(0.32, 0.5, length(vUv - 0.5));
        float a = clamp((0.985 - texture2D(uMap, vUv).r) * 1.5, 0.0, 0.6) * edge * uStrength;
        gl_FragColor = vec4(0.36, 0.3, 0.25, a);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), material);
  mesh.rotation.x = -Math.PI / 2;
  return { mesh, strength: material.uniforms.uStrength };
}

/** Two Blender lightmaps (morning, afternoon) blended on the GPU. */
export function lightmapped(am: THREE.Texture, pm: THREE.Texture) {
  am.flipY = pm.flipY = false;
  am.needsUpdate = pm.needsUpdate = true;
  const light = { value: 0 };
  const material = new THREE.MeshBasicMaterial({ map: am, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPm = { value: pm };
    shader.uniforms.uLight = light;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D uPm; uniform float uLight;")
      .replace("#include <map_fragment>", "diffuseColor *= mix(texture2D(map, vMapUv), texture2D(uPm, vMapUv), uLight);");
  };
  // the second map is only a uniform, so list both for the early GPU upload
  material.userData.upload = [am, pm];
  return { material, light };
}

/** Marks the pixels through which the next room will be drawn. */
export function createAperture(geometry: THREE.BufferGeometry) {
  const material = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: THREE.AlwaysStencilFunc,
    stencilZPass: THREE.ReplaceStencilOp,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 10;
  mesh.visible = false;
  return mesh;
}
