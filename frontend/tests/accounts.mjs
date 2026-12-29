import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge" });
const account = randomUUID() + "@example.com",
  pw = randomUUID();
try {
  const p = await browser.newPage({
    baseURL: process.env.TEST_URL || "http://127.0.0.1:3100",
    reducedMotion: "reduce",
  });
  const checkWidth = async () =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Horizontal overflow at " + p.url(),
    );
  p.setDefaultTimeout(18000);
  for (const route of ["register", "login"]) {
    await p.goto("/" + route, { waitUntil: "domcontentloaded" });
    if (route === "register")
      await p.getByLabel("Name", { exact: true }).fill("FitAI QA");
    await p.getByLabel("Email", { exact: true }).fill(account);
    await p.getByLabel("Password", { exact: true }).fill(pw);
    const result = p.waitForResponse((r) =>
      r.url().endsWith("/api/v1/" + route),
    );
    await p
      .locator("form button[type=submit],form button:not([type])")
      .first()
      .click();
    const res = await result;
    assert(res.ok(), String(res.status()));
    await p.waitForURL("**/dashboard");
    await p.getByRole("button", { name: "Sign out" }).waitFor();
    await p.goto("/dashboard/profile-settings");
    await p.getByText(account, { exact: true }).waitFor();
    if (route === "register") {
      await p.getByLabel("Training goal").fill("Strength");
      await p.getByLabel("Mobility", { exact: true }).check();
      await p.getByLabel("Available equipment").fill("Dumbbells");
      await p.getByLabel("Training environment").selectOption("Home");
      await Promise.all([
        p.waitForEvent("load"),
        p.getByRole("button", { name: "Save profile" }).click(),
      ]);
      await p.goto("/dashboard/workout-plans", {
        waitUntil: "domcontentloaded",
      });
      await p.getByLabel("Workout name").fill("QA training");
      await p.getByRole("button", { name: /^Add / }).first().click();
      await p.locator(".move select").first().selectOption("1");
      await p
        .getByRole("status")
        .filter({ hasText: "Saved to account" })
        .waitFor();
      await p.goto("/dashboard/live-workout", {
        waitUntil: "domcontentloaded",
      });
      await p.getByText("Start timer", { exact: true }).click();
      await p.getByText("Finish set", { exact: true }).click();
      await p.getByText("Session saved", { exact: true }).waitFor();
      await p.goto("/dashboard/profile-settings");
    } else {
      await p.getByLabel("Training goal").waitFor();
      assert.equal(
        await p.getByLabel("Training goal").inputValue(),
        "Strength",
      );
      const data = await (await p.request.get("/api/v1/training")).json();
      assert.deepEqual(data.preferences.goals, ["Mobility"]);
      assert.equal(data.preferences.environment, "Home");
      assert.equal(data.plan.name, "QA training");
      assert.equal(data.history[0].plan.moves.length, 1);
      await p.setViewportSize({ width: 390, height: 844 });
      await p.goto("/dashboard/nutrition");
      await p.getByLabel(/^lunch$/i).fill("Lentils");
      await p.getByText("Add glass", { exact: true }).click();
      await checkWidth();
      await p.getByText("Save diary", { exact: true }).click();
      await p.getByText("Diary saved").waitFor();
      await p.reload();
      await p.getByText("Water · 1 glass").waitFor();
      assert.equal(await p.getByLabel(/^lunch$/i).inputValue(), "Lentils");
      await p.goto("/dashboard/progress");
      await p.getByText("1 / 3", { exact: true }).waitFor();
      await checkWidth();
      await p
        .locator("summary")
        .filter({ hasText: "QA training" })
        .first()
        .waitFor();
      await p.goto("/dashboard/profile-settings");
    }
    assert(
      (await p.context().cookies()).some(
        (c) => c.name === "fitai_session" && c.httpOnly,
      ),
    );
    let code = "";
    if (route === "login") {
      await p.getByLabel("Current password").fill(pw);
      await p.getByText("Generate recovery code", { exact: true }).click();
      code = await p.locator("output").innerText();
      assert(code.length === 43);
      await checkWidth();
    }
    await p.getByRole("button", { name: "Log out" }).click();
    await p.waitForURL("**/");
    assert.equal((await p.request.get("/api/v1/me")).status(), 401);
    if (code) {
      await p.goto("/login");
      await p.getByText("Forgot password?").click();
      await p.getByLabel("Email", { exact: true }).fill(account);
      await p.getByLabel("Recovery code", { exact: true }).fill(code);
      await p.getByLabel("New password").fill(randomUUID());
      await checkWidth();
      await p.getByRole("button", { name: "Reset password" }).click();
      await p.waitForURL("**/login?updated=1");
      console.log("Diary, progress and recovery passed");
    }
    console.log(route, "profile and logout passed");
  }
} finally {
  await browser.close();
}
