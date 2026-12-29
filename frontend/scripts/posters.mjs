import fs from "node:fs";

import { chromium } from "playwright";
const files = fs.readdirSync("public/demos").filter((x) => x.endsWith(".mp4"));
const browser = await chromium.launch({ channel: "msedge" });
try {
  async function worker() {
    const p = await browser.newPage();
    while (files.length) {
      const file = files.shift();
      const data = await p.evaluate(
        async (base64) => {
          const v = document.createElement("video");
          v.src = URL.createObjectURL(
            new Blob(
              [Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0))],
              { type: "video/mp4" },
            ),
          );
          v.muted = true;
          await v.play();
          v.currentTime = v.duration * 0.35;
          await new Promise((resolve, reject) => {
            v.onseeked = resolve;
            setTimeout(() => reject(Error("Seek timeout")), 5000);
          });
          const canvas = document.createElement("canvas");
          canvas.width = 480;
          canvas.height = (480 * v.videoHeight) / v.videoWidth;
          canvas.getContext("2d").drawImage(v, 0, 0, 480, canvas.height);
          return canvas.toDataURL("image/webp", 0.82).split(",")[1];
        },
        fs.readFileSync("public/demos/" + file, "base64"),
      );
      fs.writeFileSync(
        "public/demos/" + file.replace(".mp4", ".webp"),
        Buffer.from(data, "base64"),
      );
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
} finally {
  await browser.close();
}
