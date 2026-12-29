import { member } from "./member.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({
    baseURL: "http://127.0.0.1:3100",
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const check = async () =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  await member(p);
  await p.goto("/dashboard/workout-plans");
  await click("Generate week");
  await click("Save week");
  await p.getByText("Saved to account", { exact: true }).first().waitFor();
  await check();
  await p.reload();
  await click("Load");
  await p.locator(".move").first().waitFor();
  await click("Save a copy");
  await click("Replace");
  await p.getByLabel("Choose replacement").selectOption({ index: 1 });
  await check();
  console.log("Generated, scheduled, reloaded, saved and replaced");
  await click("New workout");
  await p.getByRole("button", { name: /^Add / }).first().click();
  await p.locator(".move select").first().selectOption("2");
  await p.getByText("Start workout", { exact: true }).first().click();
  await click("Start timer");
  await click("Finish set");
  await click("Pause");
  await click("Replace");
  await p.getByLabel("Choose replacement").selectOption({ index: 1 });
  await click("Resume");
  await click("Skip rest");
  await check();
  await click("Finish set");
  await p.getByText("Session saved").waitFor();
  await p.getByText("Workout history", { exact: true }).first().click();
  await p.getByText("Training history", { exact: true }).first().waitFor();
  assert.deepEqual(errors, []);
  console.log("Live rest, replacement, pause, completion and history passed");
} finally {
  await browser.close();
}
