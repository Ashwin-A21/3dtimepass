// Runs the Blender asset pipeline. Set BLENDER=/path/to/blender if it is not found.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const candidates = [
  process.env.BLENDER,
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe",
  "/Applications/Blender.app/Contents/MacOS/Blender",
  "/usr/bin/blender",
].filter(Boolean);
const blender = candidates.find((p) => existsSync(p)) ?? "blender";
const what = process.argv[2] ?? "all";
const r = spawnSync(blender, ["-b", "--factory-startup", "-P", "blender/build_assets.py", "--", what], {
  stdio: "inherit",
});
process.exit(r.status ?? 1);
