/** Frame data in one mutable object: scrolling never re-renders React. */
export const state = {
  target: 0,
  progress: 0,
  pointer: { x: 0, y: 0 },
  smooth: { x: 0, y: 0 },
  time: 0,
};
/** Ask the demand-driven canvas for a frame. Set by the canvas once it exists. */
export const wake = { current: () => {} };
