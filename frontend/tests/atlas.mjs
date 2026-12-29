import { member } from "./member.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
fs.mkdirSync(".review", { recursive: true });
const browser = await chromium.launch({
  channel: "msedge",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    baseURL: "http://127.0.0.1:3100",
    viewport: { width: 1440, height: 950 },
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(35000);
  const errors = [];
  p.on("response", (r) => {
    if (r.status() === 404) {
      console.log("404", r.url());
      errors.push(r.url());
    }
  });
  p.on("pageerror", (e) => {
    console.log(e.message.slice(0, 140));
    errors.push(e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error")
      console.log(m.location().url, m.text().slice(0, 180));
  });
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const shot = async (s) => {
    await p.waitForTimeout(1100);
    await p
      .locator(".bodyStage")
      .first()
      .screenshot({ path: ".review/atlas" + s + ".jpg", timeout: 15000 });
  };
  await member(p);
  await p.goto("/dashboard/muscle-anatomy", { waitUntil: "domcontentloaded" });
  const stage = p.locator(".bodyStage").first();
  await stage.scrollIntoViewIfNeeded();
  await p.locator(".bodyStage[data-ready=true]").first().waitFor();
  await shot("Front");
  const canvas = stage.locator("canvas");
  const b = await canvas.boundingBox();
  await canvas.click({ position: { x: b.width * 0.55, y: b.height * 0.645 } });
  await p.waitForTimeout(800);
  assert.equal(
    (await p.locator(".muscleCopy h2").innerText()).toLowerCase(),
    "quadriceps",
  );
  await click("Back");
  await shot("Back");
  await click("Side");
  await click("Zoom in");
  await shot("Side");
  await click("Reset view");
  await p.getByLabel("Select muscle group").selectOption("Chest");
  await click("Upper chest");
  await click("Supporting");
  console.log(await p.locator(".selection").innerText());
  await p.getByLabel("Select muscle group").selectOption("Full body");
  await p.setViewportSize({ width: 390, height: 844 });
  await shot("Phone");
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  for (const [id, name] of [
    [4, "Dumbbell Curl"],
    [8, "Calf Raise"],
    [21, "Dumbbell Lateral Raise"],
  ]) {
    await p
      .locator(".guidedList button")
      .filter({ hasText: name })
      .first()
      .click();
    const popup = p.locator(".instructorDialog[open]");
    const track = popup.locator("audio");
    await track.evaluate((a) => a.play());
    await p.waitForFunction(
      () => document.querySelector("dialog[open] audio")?.currentTime > 0.2,
    );
    assert((await track.getAttribute("src")).includes("coach-" + id + ".wav"));
    await popup.getByText("Side", { exact: true }).click();
    await popup.getByText("Pause demo", { exact: true }).click();
    await popup.getByText("Close", { exact: true }).click();
    await popup.waitFor({ state: "hidden" });
    console.log("Narrated 3D demo passed", name);
  }
  await p.goto("/dashboard/exercise-library", {
    waitUntil: "domcontentloaded",
  });
  await p.locator(".exercise.arrived").first().waitFor();
  await p
    .locator(".exercise")
    .filter({ hasText: "Dumbbell Curl" })
    .first()
    .click();
  const dialog = p.locator("dialog");
  await dialog.getByText("0.5×", { exact: true }).click();
  assert.equal(
    await dialog.locator("video").evaluate((v) => v.playbackRate),
    0.5,
  );
  await click("Next step");
  await click("3D demo");
  await click("Play demo");
  await click("Rear");
  await p.waitForTimeout(900);
  await dialog
    .locator(".rigStage")
    .screenshot({ path: ".review/atlasRig.jpg" });
  await click("Pause demo");
  await click("Muscle targets");
  await dialog.locator(".bodyStage[data-ready=true]").waitFor();
  await shot("Target");
  assert.deepEqual(errors, []);
  console.log("Atlas and guided demo passed");
} finally {
  await browser.close();
}
