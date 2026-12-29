import fs from "node:fs";
import assert from "node:assert/strict";
import {
  cameraView,
  cameraFeedback,
  profile,
  pairedCounter,
} from "../src/lib/tracking.ts";
import { signals } from "../src/lib/motionMeter.ts";
const root = ".review/phase20/";
const catalog = JSON.parse(fs.readFileSync(root + "index.json"));
const views = { front: [], side: [] };
for (const item of catalog.filter((x) => x.local)) {
  const { frames, aspect } = JSON.parse(
    fs.readFileSync(root + item.id + ".json"),
  );
  for (const [, n, p] of frames) {
    if (n !== 1) continue;
    const pose = {
      aspect,
      points: p.map(([x, y, visibility]) => ({ x, y, visibility })),
    };
    const view = cameraView(pose);
    if (view) views[view].push(pose);
  }
}
assert(views.front.length > 10 && views.side.length > 10);
for (const [i, { name, category }] of catalog.entries()) {
  const mode = profile(name, category);
  const side = views.side[i % views.side.length],
    front = views.front[i % views.front.length];
  for (const [a, b] of [
    [side, front],
    [front, side],
  ]) {
    assert.match(cameraFeedback(name, mode, a, "left", b), /Match the camera/);
    assert(!cameraFeedback(name, mode, a, "left", a).startsWith("Check"));
  }
}
assert.match(
  cameraFeedback("Dumbbell Side Bend", "guide", views.side[0], "left"),
  /Face/,
);
assert.deepEqual(
  signals(
    { ...views.side[0], left: {}, right: {} },
    "left",
    "Dumbbell Side Bend",
  ),
  {},
);
for (const [values, count] of [
  [[130, 123, 112, 88, 55, 42, 69, 94, 120, 130], 1],
  [[130, 121, 110, 89, 85, 91, 110, 121, 130], 0],
  [[100, 102, 125, 149, 167, 164, 131, 106, 101], 1],
]) {
  const next = pairedCounter("Seated Cable Row");
  assert.equal(
    values.filter((elbow, i) => next("elbow", { elbow }, {}, i * 166, 1))
      .length,
    count,
  );
}
console.log(
  views.front.length,
  views.side.length,
  "front and side candidates.",
  catalog.length * 2,
  "view mismatch checks passed",
);
