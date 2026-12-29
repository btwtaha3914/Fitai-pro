// Estimate local movement relative to the background on 48 × 32 luminance frames.
export function displacement(
  a: ArrayLike<number>,
  b: ArrayLike<number>,
  spread: boolean,
) {
  const blocks: { x: number; y: number; dx: number; dy: number; w: number }[] =
    [];
  for (let y = 5; y <= 26; y += 3)
    for (let x = 5; x <= 42; x += 3) {
      const err = (u: number, v: number) => {
        let sum = 0;
        for (let j = -2; j <= 2; j++)
          for (let i = -2; i <= 2; i++) {
            const k = (y + j) * 48 + x + i;
            sum += Math.abs(a[k] - b[k + u + v * 48]);
          }
        return sum / 25 + 1.5 * (Math.abs(u) + Math.abs(v));
      };
      const start = err(0, 0);
      let cost = start,
        dx = 0,
        dy = 0;
      if (start > 5)
        for (let v = -3; v <= 3; v++)
          for (let u = -3; u <= 3; u++) {
            const e = err(u, v);
            if (e < cost) {
              cost = e;
              dx = u;
              dy = v;
            }
          }
      blocks.push({ x, y, dx, dy, w: Math.max(0, start - cost) });
    }
  const median = (key: "dx" | "dy") =>
    blocks.map((t) => t[key]).sort((x, y) => x - y)[
      Math.floor(blocks.length / 2)
    ];
  const mx = median("dx"),
    my = median("dy");
  let total = 0,
    confidence = 0;
  for (const t of blocks) {
    const speed = spread ? (t.dx - mx) * (t.x < 24 ? -1 : 1) : t.dy - my;
    const w = Math.min(30, t.w);
    total += w * speed;
    confidence += w * Math.abs(speed);
  }
  return Math.abs(total) > confidence * 0.27 ? total / 100 : 0;
}
// Only enable for supported isolated movements. Reject scene changes and bystanders.
export function visualProfile(name: string) {
  if (/\b(fly|flyes|pec deck|crossover)\b/i.test(name)) return "spread";
  if (
    /\b(leg curl|overhead (dumbbell )?extension|rollout|glute.ham raise|skullcrusher|concentration curl|dumbbell press|pulldown|bent.over row)\b/i.test(
      name,
    )
  )
    return "vertical";
}
function singleCycle(name: string, interval: number) {
  const mode = visualProfile(name);
  let prev: ArrayLike<number> | undefined,
    last = -Infinity,
    began = 0,
    direction = 0,
    out = 0,
    back = 0,
    n = 0,
    m = 0;
  function clear() {
    direction = out = back = n = m = 0;
  }
  return (
    frame: ArrayLike<number> | undefined,
    time: number,
    people: number,
  ) => {
    if (!mode) return false;
    if (people > 1 && time - last < 300) return false;
    if (!frame || people > 1 || time - last > 650 || time <= last) {
      clear();
      prev = people > 1 ? undefined : frame;
      last = time;
      return false;
    }
    if (time - last < interval) return false;
    const prior = prev;
    prev = frame;
    last = time;
    if (!prior) return false;
    let difference = 0;
    for (let i = 0; i < frame.length; i++)
      difference += Math.abs(frame[i] - prior[i]);
    if (difference > frame.length * 40) {
      clear();
      return false;
    }
    if (time - began > 12000) clear();
    const v = displacement(prior, frame, mode === "spread");
    if (Math.abs(v) < 0.09) return false;
    const sign = Math.sign(v),
      strength = Math.min(Math.abs(v), 3);
    if (!direction) {
      direction = sign;
      began = time;
    }
    if (sign === direction) {
      if (m > 0 && back > out * 0.25) {
        clear();
        direction = sign;
        began = time;
      }
      out += strength;
      n++;
      back = m = 0;
    } else if (n >= 3 && out >= 0.95) {
      back += strength;
      m++;
      if (m >= 3 && back >= Math.max(0.95, out * 0.58) && time - began >= 650) {
        clear();
        return true;
      }
    } else {
      clear();
      direction = sign;
      began = time;
      out = strength;
      n = 1;
    }
    return false;
  };
}

export function motionCycles(name: string) {
  const quick = singleCycle(name, 125),
    slow = singleCycle(name, 300);
  let a = 0,
    b = 0;
  return (f: ArrayLike<number> | undefined, t: number, n: number) => {
    const before = Math.max(a, b);
    if (quick(f, t, n)) a++;
    if (slow(f, t, n)) b++;
    return Math.max(a, b) > before;
  };
}

export function movementAssist(name: string) {
  const tick = motionCycles(name);
  let pose = 0,
    motion = 0;
  return (
    detected: boolean,
    frame: ArrayLike<number> | undefined,
    t: number,
    n: number,
  ) => {
    const before = Math.max(pose, motion);
    if (detected) pose++;
    if (frame && tick(frame, t, n)) motion++;
    return Math.max(pose, motion) > before;
  };
}
export function motionSampler(name: string) {
  const count = movementAssist(name);
  let canvas: HTMLCanvasElement | undefined,
    previous = -Infinity;
  return (detected: boolean, v: HTMLVideoElement, t: number, n: number) => {
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.width = 48;
      canvas.height = 32;
    }
    let pixels: Uint8Array | undefined;
    if (t - previous >= 125 || n > 1) {
      previous = t;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(v, 0, 0, 48, 32);
        const rgba = ctx.getImageData(0, 0, 48, 32).data;
        pixels = new Uint8Array(1536);
        for (let i = 0; i < 1536; i++) pixels[i] = rgba[4 * i + 1];
      }
    }
    return count(detected, pixels, t, n);
  };
}
