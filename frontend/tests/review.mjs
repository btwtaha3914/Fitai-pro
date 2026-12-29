import fs from "node:fs";
import { chromium } from "playwright";
import sharp from "sharp";
const read = (f) => JSON.parse(fs.readFileSync(f));
const ids = process.argv.slice(2).length
  ? process.argv.slice(2)
  : read("src/lib/check-variation.json");
const links = read("src/lib/streaming.json");
Object.assign(links, JSON.parse(process.env.REVIEW_CANDIDATES || "{}"));
const dir = ".review";
fs.mkdirSync(dir, { recursive: true });
const offsets = {
  221683: 414,
  221866: 185,
  222866: 302,
  121683: 1198,
  122683: 1252,
  193: 108,
  13834: 79,
  14834: 125,
  13494: 84,
  14615: 72,
  13683: 55,
  13866: 44,
  615: 68,
  866: 42,
  834: 56,
  494: 90,
  956: 126,
  957: 50,
  683: 64,
  670: 55,
  503: 28,
  730: 52,
  748: 56,
  364: 55,
  890: 22,
  231: 85,
  10494: 78,
  10834: 99,
  10615: 78,
  11834: 110,
  11615: 12,
  11494: 108,
  10866: 28,
  10547: 55,
  8494: 58,
  8615: 61,
  8834: 34,
};
const continuous = process.env.CONTINUOUS === "1";
if (continuous) for (const id of ids) delete offsets[id];
const browser = await chromium.launch({ channel: "msedge" });
async function worker() {
  const p = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await p.goto(
    (process.env.TEST_URL || "http://127.0.0.1:3100") + "/exercises",
    { waitUntil: "domcontentloaded" },
  );
  p.setDefaultTimeout(40000);
  while (ids.length) {
    const id = ids.shift(),
      code = links[id][0];
    try {
      await p.setContent(
        '<iframe width="640" height="360" allow="encrypted-media; fullscreen" referrerpolicy="strict-origin-when-cross-origin" src="https://' +
          (process.env.PLAYER === "standard"
            ? "www.youtube.com"
            : "www.youtube-nocookie.com") +
          "/embed/" +
          code +
          (offsets[id] ? "?start=" + offsets[id] : "") +
          '"></iframe>',
        { waitUntil: "domcontentloaded" },
      );
      const frame = p.locator("iframe"),
        v = frame.contentFrame().locator("video").first();
      await frame.contentFrame().locator("body").waitFor({ state: "attached" });
      await p.waitForTimeout(2600);
      await v.waitFor({ state: "attached" });
      await frame.click();
      await v.evaluate((v) => {
        v.muted = true;
        v.play().catch(() => {});
      });
      await v.evaluate(async (v) => {
        v.muted = true;
        for (let i = 0; i < 85; i++) {
          if (v.currentTime > 0.15 && Number.isFinite(v.duration)) return;
          await new Promise((r) => setTimeout(r, 250));
        }
        throw Error("Playback stalled");
      });
      const duration = await v.evaluate((v) => v.duration);
      let parts = [];
      for (let i = 0; i < 4; i++) {
        if (continuous) {
          await v.evaluate((v) => {
            v.playbackRate = 2;
            v.play().catch(() => {});
          });
          await p.waitForTimeout(Math.min(12000, duration * 100));
          console.log(id, await v.evaluate((v) => v.currentTime));
        } else if (offsets[id]) await p.waitForTimeout(2100);
        else
          await v.evaluate(
            async (v, n) => {
              for(let t=0;t<30&&!Number.isFinite(v.duration);t++)
                await new Promise(resolve=>setTimeout(resolve,250));
              if(!Number.isFinite(v.duration)||v.duration<=n)throw Error("Requested chapter unavailable");
              v.currentTime = Math.min(v.duration - 1, n);
              v.play().catch(() => {});
              await new Promise((resolve) => {
                v.addEventListener("seeked", resolve, { once: true });
                setTimeout(resolve,n>1000?16000:5000);
              });
            },
            offsets[id]
              ? offsets[id] + i * 3
              : id==="120683" ? [1198,1220,1252,1282][i] : [0.18, 0.38, 0.59, 0.77][i] * duration,
          );
        await p.mouse.move(780, 550);
        await p.waitForTimeout(850);
        parts.push({
          input: await sharp(await frame.screenshot())
            .resize(216, 122)
            .png()
            .toBuffer(),
          left: 216 * i,
          top: 0,
        });
      }
      await sharp({
        create: { width: 864, height: 122, channels: 3, background: "black" },
      })
        .composite(parts)
        .jpeg()
        .toFile(dir + "/" + id + ".jpg");
      console.log(id, code, Math.round(duration));
    } catch (e) {
      console.log(
        "FAIL",
        id,
        e.message.slice(0, 70),
        await p
          .frameLocator("iframe")
          .locator("body")
          .innerText({ timeout: 1000 })
          .then((t) => t.slice(0, 100))
          .catch(() => ""),
      );
    }
  }
}
try {
  await Promise.all(
    Array.from({ length: Number(process.env.WORKERS) || 2 }, worker),
  );
} finally {
  await browser.close();
}
