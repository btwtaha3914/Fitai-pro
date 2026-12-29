import fs from "node:fs";
import assert from "node:assert/strict";
import {
  cameraFeedback,
  measure,
  profile,
  pairedCounter,
  repJoint,
  feedback,
  stableFeedback,
} from "../src/lib/tracking.ts";
const root = ".review/phase20/";
const catalog = JSON.parse(fs.readFileSync(root + "index.json"));
const stats = {
  clips: 0,
  frames: 0,
  clear: 0,
  oldWarnings: 0,
  newWarnings: 0,
  lowConfidence: 0,
  confirmed: 0,
  paired: 0,
};
for (const { id, name, category, local } of catalog) {
  const mode = profile(name, category),
    j = repJoint(mode);
  if (j) {
    const wave =
      mode === "raise" || mode === "fly"
        ? [10, 12, 38, 63, 80, 86, 60, 39, 21, 12]
        : [170, 169, 134, 100, 80, 78, 96, 132, 159, 170];
    for (const [side, moving, expected] of [
      [undefined, "both", 1],
      [undefined, "occluded", 1],
      ["left", "right", 0],
      ["right", "right", 1],
      [undefined, "crowd", 0],
      ["left", "split", 0],
    ]) {
      const tick = pairedCounter(name);
      let count = 0;
      wave.forEach((a, i) => {
        const left =
          moving === "occluded"
            ? undefined
            : moving === "right"
              ? wave[0]
              : moving === "split" && i > 4
                ? undefined
                : a;
        const right = moving === "split" && i <= 4 ? undefined : a;
        if (
          tick(
            mode,
            { [j]: left },
            { [j]: right },
            i * 170,
            moving === "crowd" && i >= 2 && i <= 6 ? 2 : 1,
            side,
          )
        )
          count++;
      });
      assert.equal(count, expected, name + " " + moving);
      stats.paired++;
    }
  }
  if (!local) continue;
  const { frames, aspect } = JSON.parse(fs.readFileSync(root + id + ".json"));
  stats.clips++;
  for (const [, n, arr] of frames) {
    if (n !== 1) continue;
    stats.frames++;
    const points = arr.map(([x, y, visibility]) => ({ x, y, visibility })),
      pose = { points, aspect };
    const side = "left",
      a = measure(points, aspect, side);
    const old = feedback(mode, a),
      next = cameraFeedback(name, mode, pose, side);
    if (old.startsWith("Check")) stats.oldWarnings++;
    if (next.startsWith("Check")) stats.newWarnings++;
    const reliable = measure(points, aspect, side, 0.8);
    if (Object.keys(reliable).length < 3 || reliable.elbow == null) continue;
    stats.clear++;
    const same = cameraFeedback(name, mode, pose, side, pose);
    assert(!same.startsWith("Check"));
    const wrist = points[15],
      elbow = points[13];
    const p = points.slice();
    p[15] = {
      x: 2 * elbow.x - wrist.x,
      y: 2 * elbow.y - wrist.y,
      visibility: 0.7,
    };
    const test = { points: p, aspect };
    const bent = measure(p, aspect, side);
    if (bent.elbow == null || Math.abs(bent.elbow - reliable.elbow) < 30)
      continue;
    assert.match(
      cameraFeedback(name, mode, test, side, pose),
      /hidden|into view/,
    );
    stats.lowConfidence++;
    p[15].visibility = 0.95;
    const cue = cameraFeedback(name, mode, test, side, pose);
    assert.match(cue, /Check your elbow/);
    const stable = stableFeedback();
    for (let i = 0; i <= 5; i++)
      assert.equal(stable(cue, 150 * i, true), i === 5 ? cue : "");
    stats.confirmed++;
  }
}
assert.equal(stats.clips, 143);
assert(stats.confirmed > 100);
console.log(stats);
