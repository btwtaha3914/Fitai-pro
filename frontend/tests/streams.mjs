import { member } from "./member.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";
const read = (path) => JSON.parse(fs.readFileSync(path));
const rows = read("src/lib/catalog.json"),
  streams = read("src/lib/streaming.json"),
  meta = read("scripts/sources/metadata.json");
for (const [i, row] of rows.entries()) {
  if (row[7]) {
    assert(fs.existsSync("public/demos/" + row[7] + ".mp4"));
    continue;
  }
  const [id, title, channel] = streams[i];
  assert.match(id, /^[\w-]{11}$/);
  assert(title && channel);
  assert.deepEqual(meta[id], [title, channel]);
}
console.log(
  rows.length,
  "records covered",
  Object.keys(streams).length,
  "YouTube assignments",
);
assert.equal(new Set(Object.values(streams).map((x) => x[0])).size, 873);
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({
    baseURL: process.env.TEST_URL || "http://127.0.0.1:3100",
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(25000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  for (const width of [1440, 390]) {
    await p.setViewportSize({ width, height: 900 });
    await member(p);
    await p.goto("/exercises", { waitUntil: "domcontentloaded" });
    await p.locator(".exercise.arrived").first().waitFor();
    await p.getByRole("searchbox").fill("Forearm Plank");
    await p
      .locator(".exercise")
      .filter({ hasText: "Forearm Plank" })
      .first()
      .click();
    const frame = p.locator("dialog iframe");
    await frame.waitFor();
    assert.equal(
      await frame.getAttribute("src"),
      "https://www.youtube-nocookie.com/embed/" + streams[3][0],
    );
    assert.equal(
      await p.locator("dialog a[target=_blank]").getAttribute("href"),
      "https://www.youtube.com/watch?v=" + streams[3][0],
    );
    if (width === 1440) {
      await frame
        .contentFrame()
        .locator("body")
        .getByText(/Hospital for Special Surgery/)
        .first()
        .waitFor({ state: "attached" });
      const inner = await frame
        .contentFrame()
        .locator("body")
        .innerText({ timeout: 4000 })
        .catch(() => null);
      console.log("Embedded player", inner?.slice(0, 200));
      await frame.click();
      await frame
        .contentFrame()
        .locator("video")
        .first()
        .evaluate(
          (video) =>
            new Promise((resolve, reject) => {
              const timer = setTimeout(
                () => reject(new Error("Playback timed out")),
                30000,
              );
              video.addEventListener("timeupdate", () => {
                if (video.currentTime > 0.2) {
                  clearTimeout(timer);
                  resolve(true);
                }
              });
            }),
        );
      console.log(
        "After play",
        await frame
          .contentFrame()
          .locator("body")
          .innerText()
          .then((t) => t.slice(0, 250)),
      );
      const seconds = await frame
        .contentFrame()
        .locator("video")
        .first()
        .evaluate((el) => el.currentTime);
      console.log("Playback time", seconds);
      assert(seconds > 0, "YouTube playback did not advance");
    }
    await p.getByRole("button", { name: /Try the standard/ }).click();
    await p.locator("dialog iframe[src*='www.youtube.com']").waitFor();
    await p.getByRole("button", { name: "Close", exact: true }).click();
    await frame.waitFor({ state: "detached" });
    await p.goto("/anatomy", { waitUntil: "domcontentloaded" });
    await p.getByRole("button", { name: "Male", exact: true }).click();
    await p.getByRole("button", { name: "Select Core", exact: true }).click();
    await p.getByRole("searchbox").fill("Forearm Plank");
    await p.locator(".match summary").first().click();
    await p.locator(".match iframe").waitFor();
    assert.equal(
      await p.getByRole("button", { name: "Add Forearm Plank" }).count(),
      0,
    );
    const response = await p.request.put("/api/v1/plan", {
      headers: { origin: new URL(p.url()).origin },
      data: { name: "Integration", moves: [{ id: 3, sets: 1, reps: 20 }] },
    });
    assert(response.ok());
    await p.goto("/dashboard/live-workout", { waitUntil: "domcontentloaded" });
    await p.locator(".live iframe").waitFor();
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.evaluate(() => sessionStorage.clear());
    console.log(width, "player integration OK");
  }
  await p.goto("/exercises", { waitUntil: "domcontentloaded" });
  await p.locator(".exercise.arrived").first().waitFor();
  await p.getByRole("searchbox").fill("Spinal Stretch");
  await p
    .locator(".exercise")
    .getByText("Spinal Stretch", { exact: true })
    .first()
    .click();
  const demo = p.locator("dialog video");
  await demo.evaluate((v) => v.play());
  await p.waitForFunction(
    () => document.querySelector("dialog video")?.currentTime > 0.25,
  );
  assert(Math.abs((await demo.evaluate((v) => v.duration)) - 18) < 0.2);
  await p.getByText("See related instructor video").click();
  await p.locator("dialog iframe").waitFor();
  await p.getByText("Back to animation").click();
  await demo.waitFor();
  console.log("Chair animation playback passed");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
