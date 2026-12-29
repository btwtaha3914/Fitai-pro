import { chromium } from "playwright";
import fs from "node:fs";
const root = ".review/phase20";
fs.mkdirSync(root, { recursive: true });
const catalog = await (
  await fetch("http://127.0.0.1:8110/api/v1/exercises/index")
).json();
fs.writeFileSync(
  root + "/index.json",
  JSON.stringify(
    catalog.map(({ id, name, category, unit, local }) => ({
      id,
      name,
      category,
      unit,
      local,
    })),
  ),
);
const queue = catalog.filter(
  (x) => x.local && !fs.existsSync(root + "/" + x.id + ".json"),
);
if (process.env.REVERSE) queue.reverse();
const browser = await chromium.launch({ channel: "msedge" });
try {
  async function worker() {
    const p = await browser.newPage();
    await p.route("**/replay.html", (r) =>
      r.fulfill({
        contentType: "text/html",
        body: "<video muted playsinline></video>",
      }),
    );
    await p.route("**/vision.mjs", (r) =>
      r.fulfill({
        contentType: "text/javascript",
        path: "node_modules/@mediapipe/tasks-vision/vision_bundle.mjs",
      }),
    );
    await p.goto("http://127.0.0.1:3100/replay.html");
    await p.evaluate(async () => {
      const { FilesetResolver, PoseLandmarker } = await import("/vision.mjs");
      const files = await FilesetResolver.forVisionTasks("/pose");
      window.create = () =>
        PoseLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: "/pose/pose.task" },
          runningMode: "VIDEO",
          numPoses: 2,
          minPoseDetectionConfidence: 0.58,
          minTrackingConfidence: 0.55,
        });
    });
    while (queue.length) {
      const { id, local } = queue.shift();
      if (fs.existsSync(root + "/" + id + ".json")) continue;
      try {
        const { frames, sheet, aspect } = await p.evaluate(async (slug) => {
          const model = await window.create(),
            v = document.querySelector("video");
          try {
            await new Promise((res, rej) => {
              v.onloadeddata = res;
              v.onerror = () => rej(Error("Video failed"));
              v.src = "/demos/" + slug + ".mp4";
            });
            const canvas = document.createElement("canvas");
            canvas.width = 1440;
            canvas.height = 90;
            const ctx = canvas.getContext("2d"),
              frames = [];
            const length = Math.max(12, Math.round(v.duration * 6));
            for (let i = 0; i < length; i++) {
              const time = ((i + 0.25) * v.duration) / length;
              await new Promise((res, rej) => {
                const t = setTimeout(() => rej(Error("seek timeout")), 6000);
                v.onseeked = () => {
                  clearTimeout(t);
                  res();
                };
                v.currentTime = time;
              });
              const result = model.detectForVideo(v, Math.round(time * 1000));
              const people = result.landmarks;
              frames.push([
                Math.round(time * 1000),
                people.length,
                people.length === 1
                  ? people[0].map(({ x, y, visibility }) =>
                      [x, y, visibility].map(
                        (n) => Math.round(n * 1000) / 1000,
                      ),
                    )
                  : [],
              ]);
              result.close();
              const j = Math.floor((i * 12) / length);
              if (i === Math.ceil((j * length) / 12))
                ctx.drawImage(v, j * 120, 0, 120, 90);
            }
            return {
              frames,
              sheet: canvas.toDataURL("image/jpeg", 0.89),
              aspect: v.videoWidth / v.videoHeight,
            };
          } finally {
            model.close();
          }
        }, local);
        fs.writeFileSync(
          root + "/" + id + ".jpg",
          Buffer.from(sheet.split(",")[1], "base64"),
        );
        fs.writeFileSync(
          root + "/" + id + ".json",
          JSON.stringify({ aspect, frames }),
        );
        if (queue.length % 15 === 0) console.log(queue.length, "remaining");
      } catch (e) {
        console.log(id, e.message.slice(0, 110));
        if (!fs.existsSync(root + "/0.json") && queue.length > 133) throw e;
      }
    }
  }
  await Promise.all(
    Array.from({ length: Number(process.env.JOBS || 2) }, () => worker()),
  );
} finally {
  await browser.close();
}
