/** The exhibition on one ruler: every value is a fraction of page scroll. */
export type RoomId = "object" | "room" | "garden" | "paper" | "frames" | "final";
export type Range = readonly [number, number];
export type Overlay = "wipe" | "page";

export const T = {
  morph: [0.062, 0.118],
  enterRoom: [0.11, 0.175], // F: through the unwound sculpture
  light: [0.215, 0.305], // E: the sun moves
  wipe: [0.325, 0.41], // D: a porcelain body crosses the lens
  page: [0.505, 0.595], // B: a sheet of paper turns
  enterFrames: [0.655, 0.725], // C: through the frame
  enterFinal: [0.845, 0.885], // F: last opening
} satisfies Record<string, Range>;

export const ROOMS: { id: RoomId; name: string; at: number }[] = [
  { id: "object", name: "The object", at: 0 },
  { id: "room", name: "The impossible room", at: 0.215 },
  { id: "garden", name: "The material garden", at: 0.455 },
  { id: "paper", name: "The paper dimension", at: 0.625 },
  { id: "frames", name: "The infinite frame", at: 0.775 },
  { id: "final", name: "The composition", at: 1 },
];

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const span = (p: number, [a, b]: Range) => clamp01((p - a) / (b - a));
export const ease = (t: number) => t * t * (3 - 2 * t);
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface Plan {
  room: RoomId;
  /** seen through an opening in `room` (stencil) */
  through: RoomId | null;
  overlay: Overlay | null;
  t: number;
}

export function planAt(p: number): Plan {
  const plan = (room: RoomId, through: RoomId | null = null, overlay: Overlay | null = null, t = 0): Plan => ({ room, through, overlay, t });
  const mid = (r: Range) => (r[0] + r[1]) / 2;
  if (p < T.enterRoom[0]) return plan("object");
  if (p < T.enterRoom[1]) return plan("object", "room");
  if (p < T.wipe[0]) return plan("room");
  if (p < T.wipe[1]) return plan(p < mid(T.wipe) ? "room" : "garden", null, "wipe", span(p, T.wipe));
  if (p < T.page[0]) return plan("garden");
  if (p < T.page[1]) return plan(p < mid(T.page) ? "garden" : "paper", null, "page", span(p, T.page));
  if (p < T.enterFrames[0]) return plan("paper");
  if (p < T.enterFrames[1]) return plan("paper", "frames");
  if (p < T.enterFinal[0]) return plan("frames");
  if (p < T.enterFinal[1]) return plan("frames", "final");
  return plan("final");
}
