/** No WebGL: the same six rooms as still renders from Blender. */
const ROOMS = [
  ["object", "Aether", "An exhibition in six rooms."],
  ["room", "The impossible room", "Stairs that start and end in mid-air, lit from windows you never see."],
  ["garden", "The material garden", "Glass, glaze and satin metal."],
  ["paper", "The paper dimension", "Sheets that unroll, fold and step aside."],
  ["frames", "The infinite frame", "Each opening holds another composition."],
  ["final", "Everything, at rest", ""],
];

export default function Lite() {
  return (
    <main className="lite">
      {ROOMS.map(([img, title, text], i) => (
        <section key={img}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/stills/${img}.webp`} alt="" width={1600} height={1000} loading={i ? "lazy" : "eager"} />
          <div>
            {i ? <h2>{title}</h2> : <h1>{title}</h1>}
            {text && <p>{text}</p>}
          </div>
        </section>
      ))}
      <button className="cta" onClick={() => scrollTo({ top: 0, behavior: "smooth" })}>Walk through again</button>
    </main>
  );
}
