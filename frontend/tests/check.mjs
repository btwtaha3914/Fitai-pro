import { member } from "./member.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({
    baseURL: process.env.TEST_URL || "http://127.0.0.1:3100",
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await member(p);
  await p.goto("/");
  await p.locator(".weekly").waitFor();
  assert(
    await p
      .locator(".pulse")
      .evaluate((el) => getComputedStyle(el).animationName === "float"),
  );
  for (const [selector, name] of [
    [".rail a svg", "liftIcon"],
    [".exercise img", "photoDrift"],
    [".anatomy figure img", "photoDrift"],
    [".clipScreen", "discoverIn"],
  ]) {
    await p
      .locator(selector)
      .first()
      .evaluate((el) => el.scrollIntoView({ block: "center" }));
    await p.waitForFunction(
      ([selector, name]) =>
        getComputedStyle(document.querySelector(selector)).animationName ===
        name,
      [selector, name],
    );
  }
  await p.locator(".anatomy").scrollIntoViewIfNeeded();
  await click("Back");
  await p.locator('.anatomy img[alt="Pull-Up"]').waitFor();
  await click("Pause animation");
  assert(
    await p
      .locator(".pulse")
      .evaluate((el) => getComputedStyle(el).animationPlayState === "paused"),
  );
  await p.goto("/dashboard");
  await p.getByRole("button", { name: "Resume animation" }).waitFor();
  assert(
    await p
      .locator(".session")
      .evaluate((el) => getComputedStyle(el).animationName === "none"),
  );
  await click("Resume animation");
  await p.goto("/");
  await p.locator(".weekly").waitFor();
  await p.emulateMedia({ reducedMotion: "reduce" });
  assert(
    await p
      .locator(".pulse")
      .evaluate((el) => getComputedStyle(el).animationName === "none"),
  );
  for (const width of [1440, 1024, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 900 });
    await p.goto("/");
    await p.evaluate(() => document.fonts.ready);
    if ([1440, 390].includes(width))
      await p.screenshot({
        path: "../docs/home-" + width + ".jpg",
        quality: 85,
      });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await click("Next slide");
    await p.getByText("next move.").waitFor();
    if (width < 1100) await click("Menu");
    const links = await p
      .locator("header nav a")
      .evaluateAll((a) => a.map((x) => x.pathname));
    const check = async () =>
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        width + " " + p.url(),
      );
    await check();
    for (const url of [...new Set([...links, "/login", "/register"])]) {
      assert.equal((await p.goto(url)).status(), 200);
      await check();
      if (url === "/exercises") {
        await p.getByRole("searchbox").fill("bench press");
        assert.ok((await p.locator(".exercise").count()) > 1);
        await p.locator(".exercise").first().click();
        await p.locator("dialog video").waitFor();
        await click("Close");
        await p.getByLabel("Equipment").selectOption("Pull-up bar");
        await p.getByText(/No matches/).waitFor();
        await click("Reset filters");
        assert.equal(await p.locator(".exercise").count(), 24);
      }
      if (url === "/anatomy") {
        await click("Female");
        await click("Select Back");
        await p.locator(".match summary").first().click();
        const player = p.locator(".match video");
        await player.waitFor();
        await player.evaluate((v) => v.play());
        await p.waitForFunction(
          () => document.querySelector(".match video").currentTime > 0,
        );
        await player.evaluate((v) => v.pause());
        assert.equal(await p.locator("a[href^='/dashboard']").count(), 0);
        await p.goto("/dashboard/exercise-library");
        await p.getByRole("searchbox").fill("Pull-Up");
        await p.locator(".exercise").first().click();
        await click("Add Pull-Up");
        await p.locator("dialog").getByText("Build workout · 1").click();
        await p.locator(".move select").first().selectOption("1");
        await p.getByText("Start workout").click();
        await p.getByRole("heading", { name: "Pull-Up" }).waitFor();
        await click("Start timer");
        await click("Finish set");
        await p.getByText("Session complete").waitFor();
        await p.goto("/dashboard/workout-plans");
        await click("Remove exercise");
        await p.getByLabel("Equipment").selectOption("Dumbbells");
        await click("Generate & add 3 moves");
        assert.equal(await p.locator(".move").count(), 3);
        await p.getByRole("button", { name: "Move up" }).nth(1).click();
        await p.locator(".move select").nth(1).selectOption("10");
        await p
          .getByText("Saved to account", { exact: true })
          .first()
          .waitFor();
        await p.reload();
        await p.locator(".move").first().getByText("Dumbbell Curl").waitFor();
        assert.equal(await p.locator(".move select").nth(1).inputValue(), "10");
        await check();
        if ([1440, 390].includes(width))
          await p.screenshot({ path: "../docs/builder-" + width + ".jpg" });
        for (let n = 0; n < 3; n++)
          await p
            .getByRole("button", { name: "Remove exercise" })
            .first()
            .click();

        await p.goto("/anatomy");
        await click("Select Chest");
      }
      if (url === "/resources") {
        await p.getByLabel("Total weight").fill("100");
        await p.getByText("1 × 25 kg").waitFor();
      }
      if (
        [1440, 390].includes(width) &&
        [
          "/anatomy",
          "/exercises",
          "/resources",
          "/community",
          "/register",
        ].includes(url)
      )
        await p.screenshot({ path: "../docs" + url + "-" + width + ".jpg" });
      if (url === "/community")
        await p.getByRole("button", { name: "Like post" }).first().click();
    }
    await p.goto("/dashboard");
    await p.locator(".session").waitFor();
    if (width === 1440) await p.screenshot({ path: "../docs/dashboard.jpg" });
    for (const u of await p
      .locator("aside div a")
      .evaluateAll((a) => a.map((x) => x.pathname))) {
      assert.equal((await p.goto(u)).status(), 200);
      await check();
      if (u.endsWith("live-workout")) {
        await click("Start timer");
        await p.getByText(/0:01 elapsed/).waitFor();
        await click("Pause");
        await click("Resume");
        for (let i = 0; i < 3; i++) {
          if (i) await click("Skip rest");
          await click("Finish set");
        }
        await click("Reset");
      }
      if (u.endsWith("nutrition")) {
        await click("Add glass");
        await click("Undo");
      }
      if (u.endsWith("coach")) await click("Exercise ideas");
    }
    console.log(width, "passed");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
