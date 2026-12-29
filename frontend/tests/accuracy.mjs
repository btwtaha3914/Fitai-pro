import { withSpacing } from "../src/lib/calibration.ts";
const saved = JSON.parse(fs.readFileSync("tests/phase19-counts.json"));
import fs from "node:fs";
import assert from "node:assert/strict";
import * as current from "../src/lib/tracking.ts";
import * as meter from "../src/lib/motionMeter.ts";
const root = ".review/phase20/";
const files = fs.readdirSync(root);
const catalog = JSON.parse(fs.readFileSync(root + "index.json"));
const baseline = files.includes("tracking.ts")
  ? await import("../" + root + "tracking.ts")
  : null;
const oldMeter = baseline
  ? await import("../" + root + "motionMeter.ts")
  : null;
// Manually inspected cycles in 12-frame sample sheets. Exclude ambiguous partial reps.
const labels = {
  0: 1,
  1: 1,
  2: 1,
  4: 1,
  5: 1,
  6: 1,
  9: 2,
  13: 1,
  14: 2,
  15: 1,
  16: 1,
  17: 1,
  20: 1,
  21: 1,
  23: 1,
  24: 1,
  25: 1,
  26: 1,
  33: 1,
  34: 1,
  35: 1,
  36: 1,
  37: 1,
  38: 1,
  39: 1,
  41: 1,
  43: 1,
  44: 1,
  104: 1,
  106: 1,
  107: 1,
  108: 1,
  109: 1,
  110: 1,
  111: 1,
  113: 1,
};
const additional = {
  45: 1,
  46: 1,
  49: 1,
  56: 1,
  60: 1,
  61: 1,
  62: 1,
  63: 1,
  89: 1,
  90: 1,
  91: 1,
  95: 1,
  96: 1,
  97: 1,
  100: 1,
  101: 1,
  102: 1,
  103: 1,
};
Object.assign(labels, additional);
const fresh = [64, 65, 66, 67, 68, 69, 71, 72, 73, 76, 78, 79, 82, 83];
const added = [
  12, 18, 19, 27, 28, 29, 40, 42, 47, 70, 93, 94, 112, 115, 117, 120, 121,
];
for (const id of added) labels[id] = id === 120 ? 2 : 1;
const lossBaseline = JSON.parse(fs.readFileSync("tests/phase24-loss.json"));
const map = {};
export function replay(lib, m, item, { aspect, frames }) {
  const { name, category, unit } = item;
  const mode = lib.profile(name, category),
    joint = lib.repJoint(mode),
    kind = m.defaultMeasure(name, category, unit === "seconds");
  const merge = withSpacing(name);
  const paired = lib.pairedCounter?.(name);
  const cycle = lib.counter(),
    measure = m.motionMeter();
  let count = 0,
    seen = 0,
    last = 0,
    ambiguous = 0,
    hints = 0,
    secs = 0;
  for (const [t, n, arr] of frames) {
    const points = arr.map(([x, y, visibility]) => ({ x, y, visibility }));
    const left = lib.measure(points, aspect, "left"),
      right = lib.measure(points, aspect, "right");
    const full =
      [11, 23, 25, 27].every((k) => lib.visible(points[k])) &&
      [0, 7, 8].some((k) => lib.visible(points[k]));
    const sample =
      full ||
      (lib === current &&
        kind === "Repetitions" &&
        ["elbow", "curl", "raise", "fly"].includes(mode) &&
        left.elbow != null &&
        left.shoulder != null)
        ? m.signals({ left, right, points, aspect }, "left", name)
        : undefined;
    const spacingSample =
      n === 1
        ? (sample ?? m.signals({ left, right, points, aspect }, "left", name))
        : undefined;
    const cue = lib.cameraFeedback
      ? lib.cameraFeedback(name, mode, { points, aspect }, "left")
      : lib.feedback(mode, left) ||
        (lib.bilateralCue?.(name, mode, points, aspect, left, right) ?? "");
    const result = measure(sample, t, kind, {}, !cue);
    if (full && cue) hints++;
    secs = result.seconds;
    if (kind !== "Repetitions") continue;
    if (!joint) {
      if (merge(result.rep, spacingSample, t)) count++;
      if (full) seen++;
      continue;
    }
    if (paired) {
      if (n === 1 && (left[joint] != null || right[joint] != null)) seen++;
      if (
        merge(
          paired(mode, left, right, t, n, undefined, points),
          spacingSample,
          t,
        )
      )
        count++;
      continue;
    }
    const angle = lib.repAngle
      ? lib.repAngle(name, joint, left, right, points, "left")
      : (left[joint] ??
        (joint === "knee" &&
        /squat|leg press|leg curl|leg extension/i.test(name) &&
        !/one|single|split|pistol|alternat|lunge/i.test(name)
          ? right.knee
          : undefined));
    ambiguous = n > 1 ? ambiguous || t : 0;
    if ((ambiguous && t - ambiguous > 350) || t - last > 950)
      cycle(undefined, mode, t);
    if (angle != null) {
      seen++;
      last = t;
      if (cycle(angle, mode, t)) count++;
    }
  }
  return {
    count,
    visible: Math.round((seen / frames.length) * 100),
    secs,
    hints,
  };
}
for (const item of catalog) {
  const { name, category, id, local, unit } = item;
  const mode = current.profile(name, category),
    kind = meter.defaultMeasure(name, category, unit === "seconds");
  const tick = current.counter(),
    calc = meter.motionMeter();
  for (let i = 0; i < 45; i++) {
    const t = i * 120,
      k = 165 + Math.sin(i) * 2;
    assert(!tick(k, mode, t));
    const r = calc({ hip: 2, elbow: 3, knee: k / 35 }, t, kind);
    assert(!r.rep);
    if (i === 44) assert(!calc(undefined, t + 1, kind).rep);
  }
  const a = { mode, kind, name };
  if (local && files.includes(id + ".json")) {
    const sample = JSON.parse(fs.readFileSync(root + id + ".json"));
    Object.assign(a, replay(current, meter, item, sample), {
      expected: labels[id] ?? (fresh.includes(id) ? 1 : undefined),
      previous: lossBaseline[id].full,
      dropped: replay(current, meter, item, {
        ...sample,
        frames: sample.frames.filter((_, i) => i % 5 !== 3),
      }).count,
      mirrored: replay(current, meter, item, {
        ...sample,
        frames: sample.frames.map(([t, n, p]) => [
          t,
          n,
          p.map(([x, y, v]) => [1 - x, y, v]),
        ]),
      }).count,
    });
    if (baseline) a.old = replay(baseline, oldMeter, item, sample).count;
    else a.old = saved[id];
  }
  map[id] = a;
}
assert.equal(catalog.length, 1016);
const clips = Object.values(map).filter((x) => x.count != null);
const scored = clips.filter((x) => x.expected != null);
for (const x of scored)
  if (x.old !== x.count || x.count !== x.expected)
    console.log(x.name, x.expected, x.old, x.count, x.visible);
for (const k of ["old", "count"])
  console.log(
    k,
    scored.filter((x) => x[k] === x.expected).length,
    "of",
    scored.length,
    "absolute error",
    scored.reduce((sum, x) => sum + Math.abs(x[k] - x.expected), 0),
  );
for (const k of ["old", "count"]) {
  const group = Object.entries(additional).filter(
    ([id]) => map[id]?.[k] != null,
  );
  console.log(
    "Additional clips",
    k,
    group.filter(([id, n]) => map[id][k] === n).length,
    "of",
    group.length,
  );
}
console.log("Replayed", clips.length, "clips. Catalog checks:", catalog.length);
fs.writeFileSync(root + "phase25.json", JSON.stringify(map, null, 2));

assert.equal(clips.length, 143);
assert.equal(scored.length, Object.keys(labels).length + fresh.length);
for (const group of [
  scored.filter(
    (x) => x.expected != null && !added.some((id) => map[id] === x),
  ),
  added.map((id) => map[id]),
]) {
  for (const key of ["previous", "count"])
    console.log(
      key,
      group.filter((x) => x[key] === x.expected).length,
      "of",
      group.length,
      "absolute error",
      group.reduce((sum, x) => sum + Math.abs(x[key] - x.expected), 0),
    );
}
const columns = [
  "id",
  "name",
  "kind",
  "mode",
  "expected",
  "previous",
  "count",
  "visible",
  "dropped",
  "mirrored",
];
const csv = [
  columns.join(","),
  ...Object.entries(map).map(([id, r]) =>
    columns
      .map(
        (key) =>
          '"' + String({ id, ...r }[key] ?? "").replaceAll('"', '""') + '"',
      )
      .join(","),
  ),
];
fs.writeFileSync("../docs/phase-25-pose.csv", csv.join("\n") + "\n");

for (const key of ["dropped", "mirrored"])
  console.log(
    key,
    "exact",
    scored.filter((x) => x[key] === x.expected).length,
    "changed",
    clips.filter((x) => x[key] !== x.count).length,
  );
