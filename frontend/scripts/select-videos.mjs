import fs from "node:fs";
const read = (x) => JSON.parse(fs.readFileSync(x + ".json"));
const rows = read("src/lib/catalog"),
  meta = read("scripts/sources/metadata"),
  candidates = read("scripts/sources/candidates"),
  manual = read("scripts/sources/manual");
const normalize = (x) =>
  x
    .toLowerCase()
    .replace(/\b(db|dumbbells?)\b/g, "dumbbell")
    .replace(/\b(bb|barbells?)\b/g, "barbell")
    .replace(/\bkb\b/g, "kettlebell")
    .replace(/\b(single|1)\b/g, "one")
    .replace(
      /\b(exercise|the|a|an|with|and|on|of|to|using|for|version|bodyweight)\b/g,
      " ",
    )
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .map((s) => s.replace(/(ing|s)$/, ""))
    .filter(Boolean);
const checked = read("scripts/sources/checked");
const matches = {},
  review = [];
for (const [i, ids] of Object.entries(candidates)) {
  const name = rows[i][0],
    tokens = normalize(name);
  function score(id) {
    const words = normalize(meta[id][0]);
    return (
      tokens.filter((t) => words.includes(t)).length / tokens.length +
      (manual[i]?.includes(id) ? 2 : 0)
    );
  }
  const [id] = ids
    .filter((id) => meta[id]?.[0])
    .sort((a, b) => score(b) - score(a));
  if (!id) {
    review.push([i, name, "missing"]);
    continue;
  }
  matches[i] = [id, ...meta[id]];
  if (checked[i]?.code === id ? !checked[i].confirmed : score(id) < 0.6)
    review.push([i, name, meta[id][0]]);
}
console.log(
  Object.keys(matches).length,
  "matched",
  review.length,
  "for review",
);
fs.writeFileSync("scripts/sources/review.json", JSON.stringify(review));
fs.writeFileSync("src/lib/streaming.json", JSON.stringify(matches));

fs.writeFileSync(
  "src/lib/check-variation.json",
  JSON.stringify(review.map(([i]) => Number(i))),
);
const report = Object.entries(matches).map(([i, [code, title, channel]]) => [
  i,
  rows[i][0],
  title,
  channel,
  "https://www.youtube.com/watch?v=" + code,
  review.some(([n]) => i === n)
    ? "Check variation"
    : checked[i]?.code === code
      ? "Visual sample"
      : "Metadata match",
]);
const csv = report
  .map((line) =>
    line
      .map(
        (v) =>
          '"' +
          String(v)
            .replace(/^[=+@-]/, "'$&")
            .replaceAll('"', '""') +
          '"',
      )
      .join(","),
  )
  .join("\n");
fs.writeFileSync(
  "../docs/video-index.csv",
  "Exercise ID,Exercise,Title,Channel,Link,Status\n" + csv,
);
