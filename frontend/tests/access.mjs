import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
const browser = await chromium.launch({
  channel: "msedge",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const origin = "http://127.0.0.1:3100";
  const p = await browser.newPage({ baseURL: origin, reducedMotion: "reduce" });
  p.setDefaultTimeout(18000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  for (const width of [1440, 390]) {
    await p.setViewportSize({ width, height: 900 });
    await p.goto("/");
    await p.locator(".clipScreen").scrollIntoViewIfNeeded();
    await p.locator(".clipList button").nth(1).click();
    await p.locator(".clipScreen video").evaluate((v) => v.play());
    await p.waitForFunction(
      () => document.querySelector(".clipScreen video").currentTime > 0.1,
    );
    await p.locator(".tourButtons button").last().click();
    await p.locator(".tourBars").waitFor();
    await p.locator(".questions summary").first().click();
    await p.locator("footer").scrollIntoViewIfNeeded();
    assert.equal(await p.locator('a[href^="/dashboard"]').count(), 0);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await sharp(await p.screenshot({ fullPage: true }))
      .resize(width === 390 ? 185 : 490)
      .jpeg()
      .toFile(".review/newHome" + width + ".jpg");
    await p.goto("/anatomy");
    await click("Female");
    assert.equal(await p.locator(".bodyStage,.guidedList").count(), 0);
    await p.locator(".match summary").first().click();
    await p.locator(".match .demo").first().waitFor();
    assert.equal(
      await p.getByText("Muscle targets", { exact: true }).count(),
      0,
    );
    assert.equal(await p.locator('a[href^="/dashboard"]').count(), 0);
    console.log(width, "public page checks passed");
  }
  const path = "/dashboard/muscle-anatomy";
  await p.goto(path);
  await p.waitForURL("**/login?next=*");
  assert.equal(await p.locator(".dash").count(), 0);
  assert.equal((await p.request.get("/api/v1/coach")).status(), 401);
  const creds = {
    email: randomUUID() + "@example.com",
    password: randomUUID(),
  };
  const r = await p.request.post("/api/v1/register", {
    headers: { origin },
    data: { ...creds, experience: "Beginner", name: "Access Test" },
  });
  assert.equal(r.status(), 201);
  await p.request.post("/api/v1/logout", { headers: { origin } });
  await p.locator("input[name=email]").fill(creds.email);
  await p.locator("input[name=password]").fill(creds.password);
  await click("Log in");
  await p.waitForURL("**" + path);
  await p.locator(".guidedList").waitFor();
  assert.equal(
    await p.getByRole("button", { name: "Female", exact: true }).count(),
    0,
  );
  await p.locator(".bodyStage[data-ready=true]").waitFor();
  console.log("Private 3D, login return passed");
  await click("Sign out");
  await p.waitForURL("**/");
  await p.goto("/dashboard");
  await p.waitForURL("**/login?next=*");
  assert.deepEqual(errors, []);
  console.log("Sign out and redirect passed");
} finally {
  await browser.close();
}
