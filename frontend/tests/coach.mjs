import { member } from "./member.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({
    baseURL: "http://127.0.0.1:3100",
    reducedMotion: "reduce",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(18000);
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const ask = async (text) => {
    await p.getByLabel("Message the coach").fill(text);
    const result = p.waitForResponse(
      (r) => r.url().endsWith("/coach") && r.request().method() === "POST",
    );
    await click("Send question");
    const res = await result;
    assert(res.ok(), String(res.status()));
    const data = await res.json();
    await p
      .locator(".answer")
      .last()
      .getByText("FitAI · " + data.intent, { exact: true })
      .waitFor();
    return data;
  };
  await member(p);
  await p.goto("/dashboard/ai-fitness-coach");
  await p.getByText(/MiniLM/).waitFor();
  assert.equal((await ask("How do I do a Dumbbell Curl?")).ids[0], 4);
  await p.locator(".coachMove button").first().click();
  await p.locator("dialog[open]").waitFor();
  await click("Close");
  assert((await ask("What can I do instead?")).ids.length > 0);
  await p.reload();
  await p.locator(".answer").nth(1).waitFor();
  for (const width of [1440, 390]) {
    await p.setViewportSize({ width, height: 844 });
    await ask("Training history");
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.screenshot({ path: ".review/coach" + width + ".jpg" });
  }
  assert.equal(
    (await ask("How do I train with shoulder pain?")).intent,
    "safety",
  );
  assert(
    (await ask("Build me a 20 minute bodyweight workout plan")).moves.length,
  );
  await p.getByText("Load into planner").last().click();
  await p.locator(".move").first().waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Local model, follow-up, demo, account history, desktop, mobile, safety and plan transfer passed",
  );
} finally {
  await browser.close();
}
