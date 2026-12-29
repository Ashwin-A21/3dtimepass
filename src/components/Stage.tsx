"use client";
/** One shared canvas, rendered only when something has changed. */
import { useEffect, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { createEngine, type Engine } from "@/engine/engine";
import { state, wake } from "@/lib/state";
import type { Device } from "@/lib/device";

function Driver({ device, onReady, onError }: { device: Device; onReady: () => void; onError: () => void }) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const setDpr = useThree((s) => s.setDpr);
  const engine = useRef<Engine | null>(null);
  const perf = useRef({ frames: 0, total: 0, good: 0, ratio: Math.min(window.devicePixelRatio, device.mobile ? 1.25 : 1.5) });
  const last = useRef(0);

  useEffect(() => {
    wake.current = () => invalidate();
    const e = createEngine(gl, { calm: device.calm, mobile: device.mobile, wake: () => invalidate() });
    engine.current = e;
    setDpr(perf.current.ratio);
    e.start().then(() => (invalidate(), onReady()), onError);
    return () => {
      engine.current = null;
      wake.current = () => {};
      e.dispose();
    };
  }, [gl, invalidate, setDpr, device, onReady, onError]);

  useFrame(() => {
    const now = performance.now();
    const gap = (now - last.current) / 1000;
    last.current = now;
    const dt = Math.min(gap, 1 / 20);
    state.time += dt;

    // short, frame-rate independent easing: smooth without feeling behind
    const follow = 1 - Math.exp(-dt * 11);
    state.progress += (state.target - state.progress) * follow;
    if (Math.abs(state.target - state.progress) < 0.00004) state.progress = state.target;
    state.smooth.x += (state.pointer.x - state.smooth.x) * (1 - Math.exp(-dt * 6));
    state.smooth.y += (state.pointer.y - state.smooth.y) * (1 - Math.exp(-dt * 6));
    const settling =
      state.progress !== state.target ||
      Math.abs(state.pointer.x - state.smooth.x) + Math.abs(state.pointer.y - state.smooth.y) > 0.002;

    const alive = engine.current?.frame(dt) ?? false;
    if (alive || settling) invalidate();

    // adaptive resolution, judged only on back-to-back frames
    const s = perf.current;
    if (gap < 0.2) {
      s.total += gap;
      if (++s.frames >= 40) {
        const average = s.total / s.frames;
        const ceiling = Math.min(window.devicePixelRatio, device.mobile ? 1.25 : 1.5);
        if (average > 0.0195 && s.ratio > 0.7) {
          s.ratio = Math.max(0.7, s.ratio - 0.2);
          s.good = 0;
          setDpr(s.ratio);
        } else if (average < 0.0175 && s.ratio < ceiling && ++s.good >= 6) {
          s.ratio = Math.min(ceiling, s.ratio + 0.15);
          s.good = 0;
          setDpr(s.ratio);
        }
        s.frames = s.total = 0;
      }
    }
  }, 1);
  return null;
}

export default function Stage(props: { device: Device; onReady: () => void; onError: () => void }) {
  return (
    <Canvas
      frameloop="demand"
      flat
      linear
      gl={{ antialias: true, stencil: true, alpha: false, powerPreference: "high-performance" }}
      onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", props.onError)}
    >
      <Driver {...props} />
    </Canvas>
  );
}
