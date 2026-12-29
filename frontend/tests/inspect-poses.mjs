import fs from "node:fs";
import * as lib from "../src/lib/tracking.ts";
import * as motion from "../src/lib/motionMeter.ts";
const dir = ".review/phase20/";
const catalog = JSON.parse(fs.readFileSync(dir + "index.json"));
for (const { id, name, category } of catalog.filter((x) =>
  process.argv.slice(2).includes(String(x.id)),
)) {
  if (!fs.existsSync(dir + id + ".json")) continue;
  const { frames, aspect } = JSON.parse(fs.readFileSync(dir + id + ".json"));
  console.log(id, name);
  for (const side of ["left", "right"]) {
    const mode = lib.profile(name, category),
      joint = lib.repJoint(mode);
    const seq = frames.map(([t, n, arr]) => {
      const points = arr.map(([x, y, visibility]) => ({ x, y, visibility }));
      const a = lib.measure(points, aspect, side);
      return joint
        ? a[joint]
        : Math.round(
            100 *
              motion.signals({ points, aspect, [side]: a }, side)[
                "hand height"
              ],
          );
    });
    console.log(seq.map((x) => (Number.isFinite(x) ? x : "-")).join(" "));
  }
}
