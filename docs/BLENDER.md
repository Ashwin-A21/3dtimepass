# Assets

Everything is modelled by `blender/build_assets.py` (Blender 5.x). Set the `BLENDER`
environment variable if Blender is not where `scripts/build-assets.mjs` looks.

    npm run assets -- glb      # models -> public/models
    npm run assets -- room     # room model and its two lightmaps
    npm run assets -- maps     # matcaps and contact shadow -> public/tex
    npm run assets -- stills   # fallback renders -> public/stills
    npm run assets             # all of the above

Names the site relies on (rename them in both places):

- `ribbon.glb`: `band`, `loop`, each with the morph target `open` (the ring).
  Not Draco compressed, so the morph targets survive.
- `objects.glb`: `stair frame knot torus stack arch ball pebble plinth`, ambient
  occlusion in vertex colours.
- `paper.glb`: `sheet0`-`sheet2` with morph targets `curl` and `fold`.
- `room.glb`: one mesh with several materials; the loader adds every part.
- `room_am.webp` / `room_pm.webp`: lightmaps blended for the change of sunlight.
- The frame opening the transitions pass through is 7.36 x 4.96 units.
