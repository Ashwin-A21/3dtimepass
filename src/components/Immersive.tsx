"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import { ROOMS } from "@/lib/timeline";
import { state, wake } from "@/lib/state";
import type { Device } from "@/lib/device";
import Stage from "./Stage";
import { Copy } from "./Copy";

gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);

/** which room's words are showing, and between which scroll positions */
const WORDS = [[-1, 0.055], [0.19, 0.315], [0.41, 0.49], [0.6, 0.655], [0.735, 0.825], [0.955, 2]] as const;

export default function Immersive({ device, onError }: { device: Device; onError: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);

  const travel = useCallback(
    (at: number) => {
      const max = document.documentElement.scrollHeight - innerHeight;
      gsap.to(window, {
        scrollTo: { y: at * max, autoKill: true },
        duration: device.calm ? 0 : 1 + Math.abs(at - state.target) * 2.2,
        ease: "power2.inOut",
        overwrite: true,
      });
    },
    [device.calm],
  );

  useEffect(() => {
    history.scrollRestoration = "manual";
    scrollTo(0, 0);
    const sections = [...copy.current!.querySelectorAll("section")];
    const navs = [...document.querySelectorAll<HTMLButtonElement>(".rooms button")];
    const paint = (p: number) => {
      sections.forEach((el, i) => {
        const on = p >= WORDS[i][0] && p <= WORDS[i][1];
        el.toggleAttribute("data-on", on);
        el.inert = !on;
      });
      rail.current!.style.transform = `scaleX(${p})`;
      let room = 0;
      while (room < ROOMS.length - 1 && p > [0.14, 0.37, 0.55, 0.69, 0.87][room]) room++;
      counter.current!.textContent = `Room ${room + 1} of ${ROOMS.length}`;
      navs.forEach((b, i) => b.toggleAttribute("aria-current", i === room));
      document.documentElement.toggleAttribute("data-moved", p > 0.01);
    };
    const trigger = ScrollTrigger.create({
      trigger: track.current!,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => {
        state.target = self.progress;
        paint(self.progress);
        wake.current();
      },
    });
    paint(0);

    let target: HTMLElement | null = null;
    const move = (e: PointerEvent) => {
      state.pointer.x = (e.clientX / innerWidth) * 2 - 1;
      state.pointer.y = (e.clientY / innerHeight) * 2 - 1;
      wake.current();
      if (e.pointerType !== "mouse") return;
      const c = cursor.current!;
      c.style.translate = `${e.clientX}px ${e.clientY}px`;
      c.toggleAttribute("data-link", !!(e.target as Element).closest("button"));
      c.setAttribute("data-live", "");
      // magnetic pull for the call to action
      const magnet = (e.target as Element).closest<HTMLElement>("[data-magnetic]");
      if (target && target !== magnet) target.style.translate = "";
      target = magnet;
      if (magnet && !device.calm) {
        const r = magnet.getBoundingClientRect();
        magnet.style.translate = `${(e.clientX - r.left - r.width / 2) * 0.22}px ${(e.clientY - r.top - r.height / 2) * 0.35}px`;
      }
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("resize", wake.current);
    return () => {
      trigger.kill();
      gsap.killTweensOf(window);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("resize", wake.current);
      Object.assign(state, { target: 0, progress: 0 });
    };
  }, [device.calm]);

  return (
    <div data-ready={ready || undefined} className="immersive">
      <div className="viewport" aria-hidden>
        <Stage device={device} onReady={onReady} onError={onError} />
      </div>
      <header>
        <button className="mark" onClick={() => travel(0)}>Aether</button>
        <span ref={counter} />
      </header>
      <Copy ref={copy} onTravel={travel} />
      <nav className="rooms" aria-label="Rooms">
        <div className="rail"><div ref={rail} /></div>
        {ROOMS.map((r, i) => (
          <button key={r.id} onClick={() => travel(r.at)}>
            <b>{i + 1}</b>
            <span>{r.name}</span>
          </button>
        ))}
      </nav>
      <p className="hint" aria-hidden>Scroll<i /></p>
      <div ref={track} className="track" />
      <div ref={cursor} className="cursor" aria-hidden />
      <div className="veil" role="status">{ready ? "" : "Hanging the exhibition"}</div>
    </div>
  );
}
