export interface Device {
  lite: boolean;
  calm: boolean;
  mobile: boolean;
}

export function detectDevice(): Device {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = matchMedia("(pointer: coarse)").matches || innerWidth < 760;
  if (new URLSearchParams(location.search).has("lite")) return { lite: true, calm, mobile };
  const gl = document.createElement("canvas").getContext("webgl2", { stencil: true });
  if (!gl) return { lite: true, calm, mobile };
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "");
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const lite = /swiftshader|llvmpipe|software|basic render/i.test(gpu) || (nav.deviceMemory ?? 8) <= 2 || !!nav.connection?.saveData;
  return { lite, calm, mobile };
}
