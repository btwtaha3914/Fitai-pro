import fs from "node:fs";
import { replay } from "./accuracy.mjs";
import * as lib from "../src/lib/tracking.ts";
import * as meter from "../src/lib/motionMeter.ts";
const dir = ".review/phase20/";
import assert from "node:assert/strict";
const tracking = lib,
  motion = meter;
const catalog = JSON.parse(fs.readFileSync(dir + "index.json"));
const report = JSON.parse(fs.readFileSync(dir + "phase25.json"));
const patterns = { full: () => true };
for (let i = 0; i < 5; i++) patterns["loss" + i] = (n) => n % 5 !== i;
for (let i = 0; i < 3; i++)
  patterns["burst" + i] = (n) => (n + i * 3) % 10 >= 2;
const data = {};
for (const item of catalog) {
  const { id, local } = item;
  if (!local) continue;
  const { frames, aspect } = JSON.parse(fs.readFileSync(dir + id + ".json"));
  data[id] = {};
  for (const [k, keep] of Object.entries(patterns))
    data[id][k] = replay(tracking, motion, item, {
      frames: frames.filter((_, i) => keep(i)),
      aspect,
    }).count;
}
const file = "tests/phase24-loss.json";

const baseline = JSON.parse(fs.readFileSync(file));
const ids = Object.keys(data).filter((id) => report[id].expected != null);
for (const k of Object.keys(patterns)) {
  const exact = (d) => ids.filter((i) => d[i][k] === report[i].expected).length;
  const err = (d) =>
    ids.reduce((a, i) => a + Math.abs(d[i][k] - report[i].expected), 0);
  assert(exact(data) >= exact(baseline), k);
  assert(err(data) <= err(baseline), k);
  console.log(
    k,
    exact(baseline),
    exact(data),
    err(baseline),
    err(data),
    ids
      .filter((i) => data[i][k] !== baseline[i][k])
      .map((i) => i + "=" + data[i][k])
      .join(" "),
  );
}
fs.writeFileSync(dir + "loss25.json", JSON.stringify(data));
