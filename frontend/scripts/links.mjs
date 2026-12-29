import fs from "node:fs";
const read = (file) => JSON.parse(fs.readFileSync(file));
const source = (name) => read("scripts/sources/" + name + ".json");
const k = source("kinetic"),
  p = source("pr24"),
  r = read("src/lib/catalog.json"),
  g = read("public/guides.json");
const key = (x) => x?.toLowerCase().replace(/[^a-z0-9]/g, "");
let manual = fs.existsSync("scripts/sources/manual.json")
  ? source("manual")
  : {};
const candidates = {};
r.forEach((e, i) => {
  if (e[7]) return;
  const a =
    k.find((x) => key(x.name) == key(e[0])) ||
    k.find((x) => g[i]?.[0] && x.instructions?.join("") === g[i].join(""));
  const b = p.find((x) => key(x.name) == key(e[0]))?.videoUrl;
  candidates[i] = [
    ...new Set(
      [
        ...(manual[i] || []),
        a?.youtube?.videoId,
        b?.match(/(?:v=|youtu\.be\/)([\w-]{11})/)?.[1],
      ].filter((x) => x && /^[\w-]{11}$/.test(x)),
    ),
  ];
});
const file = "scripts/sources/metadata.json";
const meta = fs.existsSync(file) ? read(file) : {};
const queue = [...new Set(Object.values(candidates).flat())].filter(
  (id) => !meta[id],
);
const save = () => fs.writeFileSync(file, JSON.stringify(meta, null, 1));
let stopped = false;
async function worker() {
  while (queue.length && !stopped) {
    const id = queue.shift();
    try {
      const response = await fetch(
        "https://www.youtube.com/oembed?url=" +
          encodeURIComponent("https://www.youtube.com/watch?v=" + id) +
          "&format=json",
        { signal: AbortSignal.timeout(12000) },
      );
      if (response.status === 429) {
        stopped = true;
        console.log("Rate limit");
        return;
      }
      if (response.ok) {
        let d = await response.json();
        if (d.type === "video") meta[id] = [d.title, d.author_name];
      } else if ([401, 404, 403].includes(response.status))
        meta[id] = [null, response.status];
    } catch {}
    if (queue.length % 40 === 0) save();
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
}
console.log(queue.length, "metadata checks");
await Promise.all(Array.from({ length: 5 }, worker));
save();
fs.writeFileSync("scripts/sources/candidates.json", JSON.stringify(candidates));
console.log(
  "Metadata",
  Object.keys(meta).length,
  "missing",
  Object.keys(candidates).filter(
    (i) => !candidates[i].some((id) => meta[id]?.[0]),
  ),
);
