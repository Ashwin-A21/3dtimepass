# Aether

A light, editorial 3D exhibition in six rooms, walked through by scrolling.
Next.js, React Three Fiber, three.js, GSAP ScrollTrigger, assets made in Blender.

## Run

    npm install
    npm run dev        # http://localhost:3220
    npm run build && npm start

Add `?lite` to the address to see the version without WebGL.

## Rooms and transitions

| Scroll | Room | How you leave it |
|---|---|---|
| 0.00 | The object | the porcelain knot unwinds into a ring and you walk through it |
| 0.18 | The impossible room (morning turns to afternoon) | a porcelain sphere passes across the lens |
| 0.41 | The material garden | a sheet of paper rolls over the view |
| 0.60 | The paper dimension | sheets fold aside and you go through the frame behind them |
| 0.73 | The infinite frame | the last frame opens onto the finale |
| 0.89 | The composition | the pieces settle and the ring winds back into the knot |

All timings are in `src/lib/timeline.ts`.

## How it stays light

- One canvas. It draws only while something moves; the paper room at rest draws nothing.
- No realtime lights, shadows, reflections or post-processing. Blender bakes the room's
  two lightmaps and the matcaps, ambient occlusion and contact shadow.
- One room is drawn at a time. During the three "walk through" transitions a second one is
  drawn inside the opening (stencil mask). The two wipes switch rooms while covering the screen.
- Rooms load just ahead of the visitor; shaders and textures are prepared before they appear.
- Render resolution drops and recovers with the measured frame time.
- Touch screens get a lower resolution cap and fewer objects in the garden.
- `prefers-reduced-motion` stops idle movement, parallax and the two wipes.
- No WebGL, a software renderer or data saver: still renders instead.

## Layout

    blender/build_assets.py   every model, lightmap, matcap and still
    src/engine/               loaders, materials, overlays, render loop
    src/scenes/               one file per room
    src/components/           canvas, typography, navigation, fallback
    src/app/globals.css       visual system

See `docs/BLENDER.md` to rebuild the assets.
