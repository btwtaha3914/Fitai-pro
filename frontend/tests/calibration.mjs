import assert from "node:assert/strict";
import fs from "node:fs";
import {
  calibrate,
  calibratedCounter,
  spacingKey,
  withSpacing,
} from "../src/lib/calibration.ts";
import { profile, repJoint, measure, visible } from "../src/lib/tracking.ts";
import { signals, defaultMeasure } from "../src/lib/motionMeter.ts";
const root = ".review/phase20/";
const catalog = JSON.parse(fs.readFileSync(root + "index.json"));
const wave = Array.from(
  { length: 49 },
  (_, i) =>
    (1 - Math.cos(2 * Math.PI * Math.min(1, Math.max(0, (i - 8) / 32)))) / 2,
);
let trials = 0,
  ready = 0,
  replayed = 0;
for (const { name, category, id, local, unit } of catalog) {
  const mode = profile(name, category),
    preferred = spacingKey(name) ?? repJoint(mode);
  const key = preferred ?? "hip";
  const start = 2 + (id % 4) * 0.35,
    span = (id % 2 ? 1 : -1) * (0.95 + (id % 7) * 0.2);
  const sample = (x, i) => ({
    [key]: start + span * x + 0.01 * Math.sin(i),
    noise: 1 + 0.02 * Math.cos(i),
  });
  const demo = wave.map(sample);
  const model = calibrate(demo, preferred);
  assert.equal(model?.key, key, name);
  assert(!calibrate(demo.slice(0, 24), preferred));
  assert(
    !calibrate(
      demo.map((_, i) => sample(i === 20 ? 1 : 0, i)),
      preferred,
    ),
  );
  for (const rate of [0, 1, 2]) {
    const count = calibratedCounter(model);
    let n = 0,
      t = 45000;
    for (const amp of [1, 0.42, 0.94, 1.03]) {
      wave.forEach((x, i) => {
        t += 130;
        if ((rate === 1 && i % 5 === 2) || (rate === 2 && i % 10 < 2)) return;
        if (count(sample(x * amp, i), t)) n++;
      });
    }
    assert.equal(n, 3, name);
    trials++;
  }
  const missing = calibratedCounter(model);
  assert(!demo.some((v, i) => missing(v, i * 100 + (i > 29 ? 1400 : 0))));
  if (
    !local ||
    defaultMeasure(name, category, unit === "seconds") !== "Repetitions"
  )
    continue;
  const { frames, aspect } = JSON.parse(fs.readFileSync(root + id + ".json"));
  const samples = frames.map(([t, n, arr]) => {
    const points = arr.map(([x, y, visibility]) => ({ x, y, visibility }));
    const left = measure(points, aspect, "left"),
      right = measure(points, aspect, "right");
    if (
      n !== 1 ||
      ![11, 23, 25, 27].every((i) => visible(points[i])) ||
      ![0, 7, 8].some((i) => visible(points[i])) ||
      Object.keys(left).length < 3
    )
      return;
    return signals({ points, left, right, aspect }, "left", name);
  });
  const valid = samples.filter(Boolean);
  if (valid.length < samples.length * 0.8) continue;
  const trained = calibrate(valid, preferred);
  if (!trained) continue;
  ready++;
  const tick = calibratedCounter(trained);
  const result = samples.filter((sample, i) =>
    tick(sample, frames[i][0] + 45000),
  ).length;
  if (result > 0) replayed++;
}
assert.equal(catalog.length, 1016);
const merge = withSpacing("Hip Abduction Machine");
let n = 0;
wave.forEach((v, i) => {
  if (merge(i === 44, { "knee distance": 0.2 + v }, 100 * i)) n++;
});
assert.equal(n, 1);
console.log({ trials, ready, replayed });
