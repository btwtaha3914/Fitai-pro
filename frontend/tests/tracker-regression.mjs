import fs from "node:fs";
import assert from "node:assert/strict";
import {
  counter,
  feedback,
  bilateralCue,
  profile,
  repJoint,
  repAngle,
  stableFeedback,
} from "../src/lib/tracking.ts";
import { motionMeter, defaultMeasure } from "../src/lib/motionMeter.ts";
const catalog = JSON.parse(fs.readFileSync(".review/phase20/index.json"));
assert.equal(new Set(catalog.map((x) => x.id)).size, 1016);
let cases = 0;
for (const { name, category, unit } of catalog) {
  const kind = defaultMeasure(name, category, unit === "seconds"),
    mode = profile(name, category);
  for (const loss of [0, 1, 2])
    for (const fps of [6, 10, 15]) {
      const tick = counter(),
        estimate = motionMeter();
      let n = 0,
        seconds = 0;
      for (let i = 0; i < 4 * fps + (kind === "Repetitions" ? 4 : 0); i++) {
        if (i >= fps && (loss === 1 ? i % 5 === 3 : loss === 2 && i % 10 < 2))
          continue;
        const now = ((i + 1) * 1000) / fps;
        const wave = (1 - Math.cos((Math.min(i, 4 * fps) * Math.PI) / fps)) / 2;
        const val = kind === "Hold" ? 0 : wave;
        const angle =
          mode === "raise"
            ? 10 + val * 82
            : mode === "fly"
              ? 12 + val * 62
              : 170 - val * 97;
        const sample = { knee: 1.5 + val * 2, elbow: 1.2, hip: 1.7 };
        const result = estimate(sample, now, kind);
        if (
          kind === "Repetitions" &&
          (repJoint(mode) ? tick(angle, mode, now) : result.rep)
        )
          n++;
        seconds = result.seconds;
      }
      if (kind === "Repetitions") assert.equal(n, 2, name + " @ " + fps);
      else assert(seconds === 3 || (loss > 0 && seconds === 2), name);
      cases++;
    }
  const ref = { hip: 90, knee: 70, shoulder: 88 };
  assert.match(feedback(mode, { ...ref, hip: 120 }, ref), /hip/);
  assert.match(feedback(mode, { ...ref, hip: 60 }, ref), /closed/);
  assert.match(feedback(mode, { hip: 90, knee: 70 }, ref), /hidden/);
  assert.match(feedback(mode, ref, ref), /close/);
}
const p = Array.from({ length: 33 }, (_, i) => ({
  x: i % 2 ? 0.3 : 0.7,
  y: i < 23 ? 0.25 : 0.55,
  visibility: 1,
}));
const check = (name) =>
  bilateralCue(name, "knee", p, 1, { knee: 150 }, { knee: 105 });
assert.match(check("Barbell Squat"), /uneven/);
assert(!check("Single Leg Squat"));
p[12].visibility = 0.2;
assert(!check("Barbell Squat"));
assert.equal(
  repAngle("Single Leg Squat", "knee", {}, { knee: 110 }, p),
  undefined,
);
const debounce = stableFeedback();
assert(!debounce("Check", 0, true));
assert(!debounce("Check", 450, true));
assert(!debounce("", 500, true));
assert(!debounce("Check", 700, true));
assert(!debounce("Check", 1100, true));
assert.equal(debounce("Check", 1400, true), "Check");
assert(!debounce("Check", 1500, false));
for (const fps of [6, 10, 15]) {
  for (let offset = 0; offset < 10; offset++) {
    const step = 1000 / fps;
    const cue = stableFeedback();
    const tick = counter();
    for (let i = 0; i < fps * 3; i++) {
      const t = (i + 1) * step;
      const noise = 4 * Math.sin(i + offset);
      const value = i === fps ? 65 : i === fps * 2 ? undefined : 168 + noise;
      assert(!tick(value, "knee", t));
      assert(!cue(i % 3 === 0 ? "uneven" : "", t, true));
    }
  }
}
assert(!debounce("Check", 2700, true));
const spike = counter();
assert(
  ![175, 161, 146, 115, 85, 61, 165, 75, 99, 123].some((v, i) =>
    spike(v, "knee", i * 150),
  ),
);
const mirror = counter();
assert.equal(
  [66, 65, 92, 130, 160, 166, 150, 120, 85, 70].filter((v, i) =>
    mirror(v, "elbow", i * 150),
  ).length,
  1,
);
console.log(
  cases,
  "synthetic timing or movement trials and reference checks on",
  catalog.length,
  "catalog entries passed",
);

for (const { name } of catalog) {
  const confirm = stableFeedback();
  for (const at of [0, 240, 790, 1070])
    assert.equal(confirm("Check", at, true), "", name);
  assert.equal(confirm("Check", 1490, true), "Check", name);
  assert.equal(confirm("Check", 2130, true), "", name);
  assert.equal(confirm("Check", 2250, false), "", name);
}
const reset = counter();
assert(
  ![
    [0, 175],
    [170, 145],
    [350, 86],
    [530, 81],
    [1600, 165],
    [1800, 170],
  ].some(([time, val]) => reset(val, "knee", time)),
);
console.log("Interrupted cue and long-gap reset checks passed");
