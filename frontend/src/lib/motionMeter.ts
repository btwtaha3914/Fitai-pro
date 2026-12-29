import type { Angles, Point, Side } from "./tracking";
type Pose = { points: Point[]; aspect: number; left: Angles; right: Angles };
export type Measure = "Repetitions" | "Hold" | "Activity";
export function defaultMeasure(
  name: string,
  category: string,
  timed = false,
): Measure {
  const n = name.toLowerCase();
  if (
    /plank$|isometric hold|wall sit|dead hang|stomach vacuum|static hold|one handed hang/.test(
      n,
    )
  )
    return "Hold";
  if (
    /circles|jumping jacks|sit squats|burpee|toe touchers|windmills|leg raises|inchworm|torso rotation|groiners|pelvic tilt|spinal stretch|high knees|butt kicks/.test(
      n,
    )
  )
    return "Repetitions";
  if (
    /cardio|recovery/i.test(category) ||
    /carry|sprint|farmers?['’]?s? walk|rowing machine|sled drag|treadmill|skating|swimm|foam roll|smr\b|lacrosse ball|crawl/.test(
      n,
    )
  )
    return "Activity";
  if (timed || category === "Stretching" || /stretch|^plank$/.test(n))
    return "Hold";
  return "Repetitions";
}
export type Signals = Record<string, number>;
export function signals(pose: Pose, side: Side, name = "") {
  const s = side === "left" ? 0 : 1,
    p = pose.points;
  const out: Signals = {};
  const ok = (i: number) =>
    p[i]?.visibility >= 0.68 &&
    p[i].x > 0.005 &&
    p[i].x < 0.995 &&
    p[i].y > 0.005 &&
    p[i].y < 0.995;
  const shoulder = 11 + s,
    hip = 23 + s;
  if (!ok(shoulder) || !ok(hip)) return out;
  const dx = (i: number, j: number) => (p[i].x - p[j].x) * pose.aspect;
  const dy = (i: number, j: number) => p[i].y - p[j].y;
  const length = Math.hypot(dx(shoulder, hip), dy(shoulder, hip));
  if (length < 0.105) return out;
  if (/machine reverse fly/i.test(name)) {
    for (const arm of [0, 1]) {
      if (![11 + arm, 15 + arm, 23 + arm].every(ok)) continue;
      const height = Math.hypot(dx(11 + arm, 23 + arm), dy(11 + arm, 23 + arm));
      if (height >= 0.105)
        out[arm ? "right arm reach" : "left arm reach"] =
          Math.abs(dx(15 + arm, 11 + arm)) / height / 0.49;
    }
  }
  if (/^(chin[ -]?up|pull[ -]?up)$/i.test(name) && ok(13 + s))
    out["elbow elevation"] = dy(13 + s, shoulder) / length / 0.56;
  if (
    /^glute bridge$/i.test(name) &&
    Math.abs(dx(hip, shoulder)) > length * 0.65 &&
    ok(25 + s)
  )
    out["bridge lift"] = dy(hip, shoulder) / length / 0.42;
  if (
    /^(pec deck fly|incline dumbbell reverse fly|dumbbell tricep kickback|machine reverse fly)$/i.test(
      name,
    ) &&
    ok(15) &&
    ok(16)
  )
    out["wrist distance"] = Math.hypot(dx(15, 16), dy(15, 16)) / length;
  if (/^hip (abduction|adduction) machine$/i.test(name) && ok(25) && ok(26))
    out["knee distance"] = Math.hypot(dx(25, 26), dy(25, 26)) / length;
  if (/^(barbell |dumbbell |weighted ball )?side bend$/i.test(name)) {
    if (![11, 12, 23, 24].every(ok)) return out;
    const width = Math.abs(dx(11, 12));
    if (width < length * 0.4) return out;
    const lateral = dx(11, 23) + dx(12, 24),
      vertical = dy(23, 11) + dy(24, 12);
    if (vertical < length) return out;
    return {
      "torso lean": Math.atan2(lateral, vertical) / 0.22,
      "shoulder tilt": Math.atan2(dy(11, 12), width) / 0.38,
    };
  }
  for (const [k, v] of Object.entries(pose[side]))
    if (v != null) out[k] = v / (k === "ankle" ? 19 : 35);
  for (const [label, i, j, scale] of [
    ["hand height", 15 + s, shoulder, 0.55],
    ["hand reach", 15 + s, shoulder, 0.55],
    ["foot height", 27 + s, hip, 0.42],
    ["stride", 27 + s, hip, 0.48],
    ["torso lean", shoulder, hip, 0.4],
    ["head position", 0, shoulder, 0.4],
    ["heel lift", 29 + s, 31 + s, 0.14],
    ["hand spacing", 15, 16, 0.65],
    ["stance", 27, 28, 0.65],
    ["shoulder turn", 11, 12, 0.36],
    ["hip height", hip, 27 + s, 0.4],
  ] as const) {
    if (!ok(i) || !ok(j)) continue;
    const value = /height|lift/.test(label) ? dy(i, j) : dx(i, j);
    out[label] = value / length / scale;
  }
  return out;
}
export function referenceRange(samples: Signals[]) {
  const range: Signals = {};
  if (samples.length < 8) return range;
  for (const key of new Set(samples.flatMap((s) => Object.keys(s)))) {
    const vals = samples
      .map((s) => s[key])
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    if (vals.length < samples.length * 0.75) continue;
    const delta =
      vals[Math.floor(vals.length * 0.9)] - vals[Math.floor(vals.length * 0.1)];
    if (delta > 0.78) range[key] = delta;
  }
  return range;
}
export function motionMeter() {
  const familiar: Signals = {};
  let start: Signals | undefined,
    previous: Signals = {},
    anchor = "",
    peak = 0,
    started = 0,
    left = 0,
    last = 0,
    baseline = 0,
    sustained = 0,
    closed = 0,
    elapsed = 0,
    warm = 0;
  function reset() {
    start = undefined;
    previous = {};
    anchor = "";
    peak = 0;
    sustained = 0;
    closed = 0;
    warm = 0;
    left = 0;
  }
  return function update(
    input: Signals | undefined,
    now: number,
    kind: Measure,
    range: Signals = {},
    aligned = true,
  ) {
    const dt = last ? now - last : 0;
    last = now;
    let rep = false,
      tip = "";
    const result = () => ({
      rep,
      seconds: Math.floor(elapsed / 1000),
      tip,
      metric: anchor,
    });
    if (!input || Object.keys(input).length < 2 || dt > 650 || dt < 0) {
      reset();
      return result();
    }
    const v: Signals = {};
    for (const [k, x] of Object.entries(input))
      v[k] = previous[k] == null ? x : previous[k] * 0.28 + x * 0.72;
    // Reduce smoothing lag on a measured return after missed frames.
    if (
      kind === "Repetitions" &&
      dt > 230 &&
      start &&
      anchor &&
      sustained >= 3 &&
      v[anchor] != null &&
      Math.abs(input[anchor] - start[anchor]) <
        Math.abs(v[anchor] - start[anchor])
    ) {
      v[anchor] = 0.12 * previous[anchor] + 0.88 * input[anchor];
    }
    previous = v;
    if (!start) {
      start = v;
      started = now;
      return result();
    }
    const base = start;
    const delta = (k: string) => Math.abs(v[k] - base[k]);
    const keys = Object.keys(v).filter((k) => Number.isFinite(base[k]));
    if (keys.length < 2) {
      reset();
      return result();
    }
    warm++;
    if (kind === "Activity") {
      if (warm > 2) elapsed += dt;
      return result();
    }
    if (kind === "Hold") {
      const changed = keys.filter((k) => delta(k) > 0.55);
      if (!aligned || changed.length >= 2) {
        tip = "Hold timer paused. Check your position or reset the timer.";
        if (!aligned) return result();
      } else if (warm > 3) elapsed += dt;
      return result();
    }
    const trained = Object.keys(range).length > 0;
    if (!anchor) {
      const options = keys
        .filter((k) => !trained || range[k])
        .sort((a, b) => delta(b) - delta(a));
      const k = options[0];
      if (!k) {
        tip = "Show the joints used in the reference.";
        return result();
      }
      const threshold = trained ? Math.max(0.56, range[k] * 0.53) : 0.92;
      if (delta(k) >= threshold && warm >= 2) {
        anchor = k;
        sustained = 1;
        peak = delta(k);
        left = now;
      } else if (now - started > 12000) {
        reset();
      }
      return result();
    }
    if (!keys.includes(anchor)) {
      reset();
      return result();
    }
    const d = delta(anchor);
    const rawDistance = Math.abs(input[anchor] - base[anchor]);
    peak = Math.max(peak, d);
    if (d >= Math.max(0.55, peak * 0.52)) sustained++;
    if (now - left > 15000) {
      reset();
      tip = "Movement paused. Return to your start position to reset.";
      return result();
    }
    if (
      d <= Math.max(0.31, peak * 0.27) ||
      (sustained >= 3 && rawDistance <= peak * 0.2 && d <= peak * 0.42)
    )
      closed++;
    else closed = 0;
    if (closed >= 2) {
      const duration = now - started;
      const goal = trained
        ? range[anchor] * 0.74
        : Math.max(0.99, (familiar[anchor] || 0) * 0.62);
      if (sustained < 2) {
        reset();
        return result();
      }
      if (peak < goal)
        tip =
          "Your " +
          anchor +
          " moved less than before. Check the demonstration without forcing the range.";
      else if (duration < 480 || now - left < 160)
        tip = "Movement too fast to verify. Check your control.";
      else {
        rep = true;
        familiar[anchor] = familiar[anchor]
          ? familiar[anchor] * 0.8 + peak * 0.2
          : peak;
        if (baseline > 0 && duration < baseline * 0.52)
          tip =
            "That rep was faster than your previous pace. Check your control.";
        baseline = baseline ? baseline * 0.7 + duration * 0.3 : duration;
      }
      reset();
      start = v;
      started = now;
    }
    return result();
  };
}
export function consistency() {
  let seen = 0,
    prev: Signals = {},
    ref: Signals = {},
    last = 0;
  return (sample: Signals | undefined, finished: boolean, t: number) => {
    if (!sample) {
      prev = {};
      last = 0;
      return "";
    }
    for (const [k, v] of Object.entries(sample)) {
      if (!Number.isFinite(v)) continue;
      prev[k + "Low"] = Math.min(prev[k + "Low"] ?? v, v);
      prev[k + "High"] = Math.max(prev[k + "High"] ?? v, v);
    }
    if (!finished) return "";
    let cue = "";
    if (seen >= 2) {
      let biggest = 1.04;
      for (const k of Object.keys(sample)) {
        const span = prev[k + "High"] - prev[k + "Low"];
        const old = ref[k];
        if (old == null || span < 0) continue;
        const delta = Math.abs(span - old);
        if (delta > biggest && delta > old * 0.42) {
          biggest = delta;
          cue =
            "Your " +
            k +
            " movement changed. Check the demo and your camera position.";
        }
      }
      if (last && t - last < 700)
        cue = "That rep was quick. Keep the return controlled.";
    }
    for (const k of Object.keys(sample)) {
      const span = prev[k + "High"] - prev[k + "Low"];
      if (Number.isFinite(span))
        ref[k] = ref[k] == null ? span : ref[k] * 0.85 + span * 0.15;
    }
    last = t;
    seen++;
    prev = {};
    return cue;
  };
}
