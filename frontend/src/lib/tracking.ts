export type Point = { x: number; y: number; visibility: number };
export const joints = ["elbow", "shoulder", "hip", "knee", "ankle"] as const;
export type Joint = (typeof joints)[number];
export type Angles = Partial<Record<Joint, number>>;
export type Side = "left" | "right";
export const links = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 7],
  [0, 4],
  [4, 5],
  [5, 6],
  [6, 8],
  [9, 10],
  [11, 12],
  [11, 23],
  [12, 24],
  [23, 24],
  ...[0, 1].flatMap((s) =>
    [
      [11, 13],
      [13, 15],
      [15, 17],
      [15, 19],
      [15, 21],
      [17, 19],
      [23, 25],
      [25, 27],
      [27, 29],
      [27, 31],
      [29, 31],
    ].map((pair) => pair.map((i) => i + s)),
  ),
];
export function profile(name: string, category: string) {
  const n = name.toLowerCase().replace(/-/g, " ");
  if (/\bupright row\b/.test(n)) return "elbow";
  if (n === "cable crossover") return "fly";
  if (/^(quadruped glute kickback|glute kickback|back extension)$/.test(n))
    return "hip";
  if (n === "lateral lunge with reach") return "knee";
  if (
    /stretch|mobility|recovery|plyometrics|olympic|strongman/i.test(category) ||
    /calf raise|toe raise|finger|pullover|side plank|jump|snatch|clean|throw|twist|burpee|sprint|swing|roll|press out/.test(
      n,
    )
  )
    return "guide";
  if (
    /push ?up/.test(n) &&
    !/pike|handstand|knee|jack|spider|plyo|one arm|single arm/.test(n)
  )
    return "push";
  if (/^(front |forearm |high |low )?plank$/.test(n)) return "plank";
  if (
    /squat|lunge|leg press|leg extension|leg curl|hamstring curl|step up/.test(
      n,
    )
  )
    return "knee";
  if (/^(?:.* )?(?:pec deck fly|machine fly|pec deck)$/.test(n)) return "fly";
  if (/deadlift|hip thrust|glute bridge|good morning/.test(n)) return "hip";
  if (
    /curl/.test(n) &&
    !/wrist|preacher|concentration|lying|incline|spider|prone|drag|reverse|leg|overhead|high cable|cross body|machine|zot(t)?man/.test(
      n,
    )
  )
    return "curl";
  if (
    /lateral raise|front raise|front dumbbell raise|side raise/.test(n) &&
    !/bent|lying|rear|incline/.test(n)
  )
    return "raise";
  if (
    /face pull|arnold press|dumbbell press|floor press|overhead dumbbell extension|skullcrusher|tricep extension|bench press|chest press|shoulder press|military press|overhead press|pull ?down|chin ?up|pull ?up|tricep|pushdown|curl|dip|row\b/.test(
      n,
    ) &&
    !/wrist|upright|straight arm|pullover/.test(n)
  )
    return "elbow";
  return "guide";
}
export function visible(p: Point | undefined) {
  return (
    !!p &&
    p.visibility >= 0.65 &&
    p.x > 0.005 &&
    p.x < 0.995 &&
    p.y > 0.005 &&
    p.y < 0.995
  );
}
export function measure(
  p: Point[],
  aspect: number,
  side: Side,
  confidence = 0.65,
) {
  const s = side === "left" ? 0 : 1;
  const angles: Angles = {};
  const indices = [
    [11, 13, 15],
    [13, 11, 23],
    [11, 23, 25],
    [23, 25, 27],
    [25, 27, 31],
  ];
  indices.forEach((a, i) => {
    const [u, v, w] = a.map((x) => p[x + s]);
    if (![u, v, w].every((x) => visible(x) && x.visibility >= confidence))
      return;
    if (
      Math.min(
        ...[u, w].map((t) => Math.hypot((t.x - v.x) * aspect, t.y - v.y)),
      ) < 0.035
    )
      return;
    const theta = (t: Point) => Math.atan2(t.y - v.y, (t.x - v.x) * aspect);
    angles[joints[i]] = Math.round(
      (Math.acos(Math.cos(theta(u) - theta(w))) * 180) / Math.PI,
    );
  });
  return angles;
}
export type Mode = ReturnType<typeof profile>;
export function repJoint(mode: Mode): Joint | undefined {
  if (mode === "guide" || mode === "plank") return;
  return mode === "raise" || mode === "fly"
    ? "shoulder"
    : mode === "knee"
      ? "knee"
      : mode === "hip"
        ? "hip"
        : "elbow";
}
export function feedback(mode: Mode, a: Angles, target?: Angles) {
  if (target) {
    const common = joints.filter((k) => a[k] != null && target[k] != null);
    if (common.length < 2) return "Bring the reference joints into view.";
    const gap = (k: Joint) => Math.abs(a[k]! - target[k]!);
    const k = common.sort((x, y) => gap(y) - gap(x))[0];
    if (gap(k) > 22)
      return (
        "Check your " +
        k +
        (a[k]! > target[k]!
          ? " angle. It looks more open than the reference."
          : " angle. It looks more closed than the reference.") +
        " Don’t force the angle."
      );
    if (common.length < Object.keys(target).length)
      return "Some reference joints are hidden. Check your camera angle.";
    return "Visible angles are close to your reference.";
  }
  if ((mode === "push" || mode === "plank") && a.hip != null && a.hip < 149)
    return "Check your hip position. Keep shoulders, hips and ankles in a line.";
  if (mode === "curl" && a.shoulder != null && a.shoulder > 43)
    return "Check for elbow drift. Keep your upper arm close to your side.";
  if (mode === "raise" && a.elbow != null && a.elbow < 118)
    return "Check your elbow bend. Keep a soft bend without curling the weight.";
  const k = repJoint(mode);
  if (k && a[k] == null)
    return "Move back or turn so your " + k + " is visible.";
  if (mode === "plank" && a.hip == null)
    return "Show your shoulder, hip and knee from the side.";
  return "";
}
// Use the opposite side only for coupled bilateral movements with an obscured working joint.
export function repAngle(
  name: string,
  joint: Joint,
  near: Angles,
  far: Angles,
  points: Point[] = [],
  side: Side = "left",
) {
  const n = name.toLowerCase().replaceAll("-", " ");
  if (
    /one |single|split|pistol|alternat|lunge|unilateral|stagger|kickstand/.test(
      n,
    )
  )
    return near[joint];
  if (
    (joint === "knee" && /squat|leg press|leg curl|leg extension/.test(n)) ||
    (joint === "hip" && /deadlift|good morning|hip thrust|bridge/.test(n)) ||
    (joint === "shoulder" && /raise|pec deck/.test(n)) ||
    (joint === "elbow" &&
      /skullcrusher|press|push ?up|chin ?up|pull ?up|barbell|bar curl|triceps? dip|chest dip/.test(
        n,
      ))
  ) {
    if (near[joint] == null) return far[joint];
    if (far[joint] != null && points.length >= 33) {
      const chain =
        joint === "knee"
          ? [23, 25, 27]
          : joint === "hip"
            ? [11, 23, 25]
            : joint === "shoulder"
              ? [13, 11, 23]
              : [11, 13, 15];
      const strength = (s: number) =>
        Math.min(...chain.map((i) => points[i + s].visibility));
      const selected = side === "left" ? 0 : 1;
      if (strength(1 - selected) > strength(selected) + 0.13) return far[joint];
    }
  }
  return near[joint];
}

export function counter(row = false) {
  let prior: number | undefined,
    returned = 0,
    origin = 0,
    opposite = false,
    started = 0,
    last = 0,
    first = 0,
    extreme = 0,
    visits = 0;
  function clear() {
    prior = undefined;
    returned = 0;
    origin = 0;
    opposite = false;
    visits = 0;
  }
  return (value: number | undefined, mode: Mode, time: number) => {
    if (value == null || !Number.isFinite(value) || value < 0 || value > 180) {
      clear();
      return false;
    }
    if (time - last > 950 || time <= last || time - started > 15000) clear();
    const prev = prior;
    const abrupt =
      prior != null && Math.abs(prior - value) > 45 && time - last < 260;
    prior = value;
    last = time;
    const compactRow =
      row &&
      mode === "elbow" &&
      ((!origin && value >= 120) || (origin === 1 && first < 145));
    const low = compactRow
      ? 60
      : mode === "raise"
        ? 32
        : mode === "fly"
          ? 26
          : mode === "hip"
            ? 125
            : mode === "elbow" || mode === "curl"
              ? 110
              : 119;
    const high = compactRow
      ? 120
      : mode === "raise"
        ? 68
        : mode === "fly"
          ? 53
          : mode === "elbow" || mode === "curl" || mode === "knee"
            ? 145
            : 151;
    const zone = value <= low ? -1 : value >= high ? 1 : 0;
    if (!origin) {
      if (zone) {
        origin = zone;
        started = time;
        first = value;
        extreme = value;
      }
      return false;
    }
    // One measured crossing plus a nearby sample can confirm a brief turnaround.
    const nearTurn = (x: number) =>
      origin === 1 ? x <= low + 5 : x >= high - 5;
    if (zone === -origin || (visits > 0 && nearTurn(value))) {
      if (!visits && prev != null && nearTurn(prev)) visits++;
      returned = 0;
      extreme =
        origin === 1 ? Math.min(value, extreme) : Math.max(value, extreme);
      visits++;
      if (
        visits >= 2 &&
        Math.abs(first - extreme) >= (mode === "fly" ? 30 : 36)
      )
        opposite = true;
      return false;
    }
    if (!opposite && visits) {
      visits = 0;
      extreme = first;
    }
    if (!opposite && zone === origin) {
      first = origin === 1 ? Math.max(first, value) : Math.min(first, value);
      visits = 0;
      extreme = first;
    }
    if (!opposite) return false;
    const closing =
      prev != null &&
      (value - prev) * origin >= 3 &&
      (origin === 1 ? value >= high - 6 : value <= low + 6) &&
      Math.abs(value - extreme) >= 40;
    if (zone === origin || closing) returned++;
    else if (!(
      returned && (origin === 1 ? value >= high - 6 : value <= low + 6)
    )) {
      returned = 0;
      return false;
    } else returned++;
    if (returned < 2 && abrupt) return false;
    returned = 0;
    const ok = time - started >= 650;
    started = time;
    opposite = false;
    visits = 0;
    first = value;
    extreme = value;
    return ok;
  };
}

export function nearest<T extends Record<Side, Angles>>(
  a: Angles,
  side: Side,
  frames: T[],
) {
  let best: T | undefined,
    score = Infinity;
  for (const frame of frames) {
    const b = frame[side],
      keys = joints.filter((k) => a[k] != null && b[k] != null);
    if (keys.length < 3) continue;
    const distance =
      keys.reduce((sum, k) => sum + Math.abs(a[k]! - b[k]!), 0) / keys.length +
      (5 - keys.length) * 6;
    if (distance < score) {
      best = frame;
      score = distance;
    }
  }
  return best;
}
export function moving(samples: Angles[]) {
  return (
    samples.length >= 8 &&
    joints.some((k) => {
      const v = samples
        .map((x) => x[k])
        .filter((x): x is number => x != null)
        .sort((a, b) => a - b);
      return (
        v.length >= 8 &&
        v[Math.floor(v.length * 0.9)] - v[Math.floor(v.length * 0.1)] >= 18
      );
    })
  );
}

export function bilateralCue(
  name: string,
  mode: Mode,
  p: Point[],
  aspect: number,
  left: Angles,
  right: Angles,
) {
  const joint = repJoint(mode);
  if (
    !joint ||
    !/squat|bench press|shoulder press|overhead press|barbell curl|push[ -]?up|lateral raise|leg press/i.test(
      name,
    ) ||
    /alternat|single|one[ -]|split|pistol|stagger|lunge|offset|one arm/i.test(
      name,
    )
  )
    return "";
  const a = left[joint],
    b = right[joint];
  if (
    a == null ||
    b == null ||
    Math.abs(a - b) < 32 ||
    ![11, 12, 23, 24].every((i) => visible(p[i]))
  )
    return "";
  const width = Math.abs(p[11].x - p[12].x) * aspect;
  const trunk = Math.abs(p[11].y + p[12].y - p[23].y - p[24].y) / 2;
  if (
    trunk < 0.14 ||
    width < trunk * 0.53 ||
    Math.abs(p[11].y - p[12].y) > trunk * 0.22
  )
    return "";
  return (
    "Your " +
    joint +
    " angles look uneven. Check the camera angle and compare both sides."
  );
}
export function stableFeedback() {
  let active = "",
    candidate = "",
    observations = 0,
    since = 0,
    last = 0;
  return (input: string, t: number, valid: boolean) => {
    if (!valid || t - last > 500 || t <= last) {
      observations = 0;
      active = "";
      candidate = "";
      since = t;
    }
    last = t;
    if (!valid) return "";
    if (candidate !== input) {
      candidate = input;
      observations = 0;
      since = t;
    }
    observations++;
    if (
      observations >= (candidate ? 3 : 2) &&
      t - since >= (candidate ? 650 : 240)
    )
      active = candidate;
    return active;
  };
}

/** Keep each limb's cycle intact. Shared reps advance only the leading total. */
export function pairedCounter(name = "") {
  const coupled =
    /squat|leg[ -](press|curl|extension)/i.test(name) &&
    !/one[ -]|single|split|pistol|alternat|lunge|unilateral|stagger|kickstand/i.test(
      name,
    );
  const row = /\brow\b/i.test(name) && !/upright/i.test(name);
  const left = counter(row),
    right = counter(row);
  let l = 0,
    r = 0,
    ambiguous: number | undefined;
  return (
    mode: Mode,
    a: Angles,
    b: Angles,
    time: number,
    people: number,
    side?: Side,
    points: Point[] = [],
  ) => {
    const joint = repJoint(mode);
    if (!joint) return false;
    if (people !== 1) {
      ambiguous ??= time;
      if (time - ambiguous > 350) {
        left(undefined, mode, time);
        right(undefined, mode, time);
      }
      return false;
    }
    ambiguous = undefined;
    if (!side && coupled && joint === "knee") {
      const angle = repAngle(name, joint, a, b, points);
      return angle != null && left(angle, mode, time);
    }
    const before = Math.max(l, r);
    if (side !== "right" && a[joint] != null && left(a[joint], mode, time)) l++;
    if (side !== "left" && b[joint] != null && right(b[joint], mode, time)) r++;
    return Math.max(l, r) > before;
  };
}

type CameraPose = { points: Point[]; aspect: number };
// A turn toward the lens changes projected angles even when form is unchanged.
export function cameraView({ points: p, aspect }: CameraPose) {
  if (![11, 12, 23, 24].every((i) => visible(p[i]) && p[i].visibility >= 0.8))
    return;
  const span = (i: number, j: number) =>
    Math.hypot((p[i].x - p[j].x) * aspect, p[i].y - p[j].y);
  const torso = (span(11, 23) + span(12, 24)) / 2;
  if (torso < 0.12) return;
  const shoulders = span(11, 12) / torso,
    hips = span(23, 24) / torso;
  if (shoulders < 0.27 && hips < 0.22) return "side";
  if (shoulders > 0.6 && hips > 0.34) return "front";
}
export function cameraFeedback(
  name: string,
  mode: Mode,
  pose: CameraPose,
  side: Side,
  ref?: CameraPose,
) {
  const left = measure(pose.points, pose.aspect, "left", 0.8);
  const right = measure(pose.points, pose.aspect, "right", 0.8);
  const current = side === "left" ? left : right;
  if (ref) {
    const view = cameraView(pose),
      original = cameraView(ref);
    if (view && original && view !== original)
      return "Match the camera angle used for your reference before comparing form.";
    const target = measure(ref.points, ref.aspect, side, 0.8);
    if (Object.keys(target).length < 2)
      return "Capture a clearer reference with more joints visible.";
    const cue = feedback(mode, current, target);
    if (
      cue.startsWith("Visible angles") &&
      Object.keys(target).length <
        Object.keys(measure(ref.points, ref.aspect, side)).length
    )
      return "Some reference joints are unclear. Check the camera angle.";
    return cue;
  }
  if (
    /^(barbell |dumbbell |weighted ball )?side bend$/i.test(name) &&
    cameraView(pose) === "side"
  )
    return "Face the camera so both shoulders and hips are visible.";
  return (
    feedback(mode, current) ||
    bilateralCue(name, mode, pose.points, pose.aspect, left, right)
  );
}
