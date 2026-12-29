import { chromium } from "playwright";
import fs from "node:fs";
const dir = ".review/phase20/";
const db = JSON.parse(fs.readFileSync(dir + "index.json"));
const report = JSON.parse(fs.readFileSync(dir + "phase24.json"));
const b = await chromium.launch({ channel: "msedge" });
try {
  const page = await b.newPage();
  await page.route("http://localhost:8987/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<video muted playsinline></video>",
    }),
  );
  await page.goto("http://localhost:8987/");
  for (const { id, local } of db) {
    if (
      !local ||
      report[id].expected == null ||
      fs.existsSync(dir + "camera-" + id + ".json")
    )
      continue;
    const bytes = fs
      .readFileSync("public/demos/" + local + ".mp4")
      .toString("base64");
    const frames = await page.evaluate(async (bytes) => {
      const v = document.querySelector("video");
      const blob = new Blob(
        [Uint8Array.from(atob(bytes), (x) => x.charCodeAt(0))],
        { type: "video/mp4" },
      );
      v.src = URL.createObjectURL(blob);
      await new Promise((res, rej) => {
        v.onloadeddata = res;
        v.onerror = rej;
      });
      const c = document.createElement("canvas");
      c.width = 48;
      c.height = 32;
      const ctx = c.getContext("2d", { willReadFrequently: true }),
        frames = [];
      const count = Math.max(12, Math.round(v.duration * 6));
      for (let i = 0; i < count; i++) {
        await new Promise((res, rej) => {
          v.onseeked = res;
          v.onerror = rej;
          v.currentTime = ((i + 0.25) * v.duration) / count;
        });
        ctx.drawImage(v, 0, 0, 48, 32);
        const a = ctx.getImageData(0, 0, 48, 32).data;
        frames.push(Array.from({ length: 1536 }, (_, k) => a[k * 4 + 1]));
      }
      URL.revokeObjectURL(v.src);
      return frames;
    }, bytes);
    fs.writeFileSync(dir + "camera-" + id + ".json", JSON.stringify(frames));
  }
} finally {
  await b.close();
}
