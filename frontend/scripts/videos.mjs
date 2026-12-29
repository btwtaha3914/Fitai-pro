import fs from "node:fs";
import { createHash } from "node:crypto";
const rows = JSON.parse(fs.readFileSync("scripts/sources/videos.json"));
fs.mkdirSync("public/demos", { recursive: true });
const failures = [];
async function worker() {
  while (rows.length) {
    const { slug, video } = rows.shift();
    if (
      !/^[a-z0-9-]+$/.test(slug) ||
      video.path !== "media/video/" + slug + ".mp4"
    )
      throw Error(slug);
    const file = "public/demos/" + slug + ".mp4";
    const valid = (b) =>
      b.length === video.bytes &&
      createHash("sha256").update(b).digest("hex") === video.sha256;
    if (fs.existsSync(file) && valid(fs.readFileSync(file))) continue;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(
          "https://raw.githubusercontent.com/namnq/workout-free-videos/main/" +
            video.path,
          { signal: AbortSignal.timeout(30000) },
        );
        const bytes = Buffer.from(await res.arrayBuffer());
        if (!res.ok || !valid(bytes))
          throw Error(res.status + " checksum mismatch");
        fs.writeFileSync(file, bytes);
        break;
      } catch (e) {
        if (attempt === 2) failures.push([slug, e.message]);
        else await new Promise((r) => setTimeout(r, 1000));
      }
    }
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
console.log("Failed", failures);
if (failures.length) process.exitCode = 1;
