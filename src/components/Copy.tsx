/** Editorial typography for the six rooms. Motion is plain CSS. */
import { forwardRef } from "react";

const letters = (word: string) =>
  [...word].map((c, i) => (
    <span key={i} className="ch" aria-hidden>
      <span style={{ "--i": i } as React.CSSProperties}>{c === " " ? "\u00a0" : c}</span>
    </span>
  ));

export const Copy = forwardRef<HTMLElement, { onTravel: (at: number) => void }>(function Copy({ onTravel }, ref) {
  return (
    <main ref={ref} className="copy">
      <section className="c-object">
        <h1 aria-label="Aether">{letters("Aether")}</h1>
        <p className="side rise">An exhibition in six rooms</p>
        <p className="note rise">Object 1. A single loop of unglazed porcelain, turning slowly. Scroll to walk toward it.</p>
      </section>
      <section className="c-room">
        <h2><span className="line"><span>The impossible</span></span><span className="line"><span>room</span></span></h2>
        <p className="rise">Stairs that start and end in mid-air, lit from windows you never see.</p>
      </section>
      <section className="c-garden">
        <h2><span className="line"><span>The material</span></span><span className="line"><span>garden</span></span></h2>
        <p className="rise">Glass, glaze and satin metal. Move across them and they give way.</p>
        <p className="side rise">Glass, ceramic, metal, stone</p>
      </section>
      <section className="c-paper">
        <h2><span className="line"><span>The paper dimension</span></span></h2>
        <p className="rise">Seven sheets unroll, fold and step aside.</p>
      </section>
      <section className="c-frames">
        <h2><span className="line"><span>The infinite</span></span><span className="line"><span>frame</span></span></h2>
        <p className="side rise">Each opening holds another composition</p>
      </section>
      <section className="c-final">
        <h2><span className="line"><span>Everything, at rest</span></span></h2>
        <div className="rise actions">
          <button className="cta" data-magnetic onClick={() => onTravel(0)}>Walk through again</button>
          <button className="link" onClick={() => onTravel(0.455)}>Back to the garden</button>
        </div>
      </section>
    </main>
  );
});
