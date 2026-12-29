import type { Signals } from "./motionMeter";
export type Calibration = { key: string; start: number; span: number };
const median = (v: number[]) =>
  [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
// Learn a signed excursion from the two resting windows and a sustained extreme.
export function calibrate(
  frames: Signals[],
  preferred?: string,
): Calibration | undefined {
  if (frames.length < 12) return;
  const edge = Math.max(3, Math.floor(frames.length * 0.12));
  let best: Calibration | undefined,
    score = 0;
  for (const key of new Set(frames.flatMap(Object.keys))) {
    const values = frames.map((f) => f[key]);
    const valid = values.filter(Number.isFinite);
    const head = values.slice(0, edge).filter(Number.isFinite),
      tail = values.slice(-edge).filter(Number.isFinite);
    if (
      valid.length < frames.length * 0.8 ||
      head.length < edge * 0.65 ||
      tail.length < edge * 0.65
    )
      continue;
    const a = median(head),
      b = median(tail),
      start = (a + b) / 2;
    const sorted = valid
      .map((x) => x - start)
      .sort((x, y) => Math.abs(y) - Math.abs(x));
    const span = sorted[Math.max(1, Math.floor(valid.length * 0.09))];
    const size = Math.abs(span);
    if (size < 0.78 || Math.abs(a - b) > size * 0.24) continue;
    const noise = median([...head, ...tail].map((x) => Math.abs(x - start)));
    if (noise > size * 0.13) continue;
    const phase = values.map((x) => (x - start) / span);
    if (
      !phase.some((x, i) => x >= 0.8 && phase[i + 1] >= 0.8) ||
      phase.filter((x) => x < -0.35).length > valid.length * 0.08
    )
      continue;
    const quality =
      ((((key === preferred ? 5 : 1) * Math.min(3, size)) / (1 + noise * 5)) *
        valid.length) /
      frames.length;
    if (quality > score) {
      best = { key, start, span };
      score = quality;
    }
  }
  return best;
}
export function calibratedCounter(model: Calibration) {
  let offset = 0,
    gain = 1,
    peak = 0,
    away = 0,
    home = 0,
    last = -Infinity,
    started = 0,
    ready = false;
  function reset() {
    peak = away = home = 0;
    ready = false;
  }
  return (sample: Signals | undefined, t: number) => {
    if (t - last > 650 || t <= last || (ready && t - started > 15000)) reset();
    const value = sample?.[model.key];
    if (value == null || !Number.isFinite(value)) return false;
    last = t;
    const phase = (value - model.start) / model.span - offset;
    if (phase < -0.35 || phase > 1.65) {
      reset();
      return false;
    }
    if (!ready) {
      home = Math.abs(phase) <= 0.23 ? home + 1 : 0;
      if (home >= 2) {
        ready = true;
        started = t;
        home = 0;
      }
      return false;
    }
    if (phase > 0.34 && peak === 0) started = t;
    peak = Math.max(peak, phase);
    if (phase >= Math.max(0.72, gain * 0.8)) away++;
    else if (away < 2) away = 0;
    home = Math.abs(phase) <= 0.24 ? home + 1 : 0;
    if (home < 2) return false;
    const counted = away >= 2 && t - started >= 480;
    if (counted) {
      gain = Math.max(0.92, Math.min(1.1, 0.8 * gain + 0.2 * peak));
      offset = Math.max(-0.07, Math.min(0.07, offset + 0.15 * phase));
    }
    peak = home = away = 0;
    started = t;
    return counted;
  };
}
// Spacing uses torso units to cancel distance from the camera.
export function spacingKey(name: string) {
  if (/^(chest dip|triceps dip|parallel bar dip)$/i.test(name))
    return "hand height";
  if (/^(chin[ -]?up|pull[ -]?up)$/i.test(name)) return "elbow elevation";
  if (/^glute bridge$/i.test(name)) return "bridge lift";
  if (
    /^(pec deck fly|incline dumbbell reverse fly|dumbbell tricep kickback|machine reverse fly)$/i.test(
      name,
    )
  )
    return "wrist distance";
  if (/^hip (abduction|adduction) machine$/i.test(name)) return "knee distance";
}
export function spacingCounter(name: string,key:string|undefined=spacingKey(name)) {
  if (!key) return;
  let base: number | undefined,
    peak = 0,
    away = 0,
    last = -Infinity,
    seen = -Infinity,
    started = 0,
    prior = 0;
  const threshold = key === "knee distance" ? 0.48 : 0.72;
  return (sample: Signals | undefined, time: number) => {
    if (!sample || time - seen > 650 || time <= seen) base = undefined;
    seen = time;
    const v = sample?.[key];
    if (v == null || !Number.isFinite(v)) return false;
    if (
      base == null ||
      time - last > 1450 ||
      time <= last ||
      time - started > 15000
    ) {
      base = prior = v;
      last = started = time;
      peak = away = 0;
      return false;
    }
    last = time;
    const delta = v - base;
    const returning = Math.abs(delta) < Math.abs(prior - base);
    prior = v;
    if (Math.abs(delta) > Math.abs(peak)) peak = delta;
    if (Math.abs(delta) >= threshold && delta * peak > 0) away++;
    if (
      away >= 2 &&
      returning &&
      Math.abs(delta) <= Math.abs(peak) * 0.34 &&
      time - started >= 650
    ) {
      base = v;
      peak = away = 0;
      started = time;
      return true;
    }
    if (Math.abs(delta) < threshold * 0.23) {
      peak = away = 0;
    }
    return false;
  };
}
export function withSpacing(name: string) {
  const sensors=[spacingCounter(name)]
  if(/machine reverse fly/i.test(name))sensors.push(spacingCounter(name,"left arm reach"),spacingCounter(name,"right arm reach"))
  const totals=sensors.map(()=>0)
  let regular=0
  return(primary:boolean,sample:Signals|undefined,t:number)=>{
   if(!sensors[0])return primary
   const before=Math.max(regular,...totals)
   if(primary)regular++
   sensors.forEach((tick,i)=>{if(tick?.(sample,t))totals[i]++})
   return Math.max(regular,...totals)>before
  }
}
