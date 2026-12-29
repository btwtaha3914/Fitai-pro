import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({ reducedMotion: "no-preference" });
  await p.goto(process.env.TEST_URL || "http://127.0.0.1:3100", {
    waitUntil: "domcontentloaded",
  });
  for (const src of ["eclipse", "0", "2", "eclipse"]) {
    const hero = p.locator('.hero > img[src="/' + src + '.webp"]');
    await hero.waitFor({ timeout: 12000 });
    await p.locator(".hero .pulse").waitFor();
    assert.equal(
      await hero.evaluate((el) => getComputedStyle(el).animationName),
      "heroDrift",
    );
    console.log(src, "animated");
  }
  await p.getByRole("button", { name: "Pause animation" }).click();
  await p.waitForTimeout(8500);
  assert.equal(
    await p.locator(".hero > img").getAttribute("src"),
    "/eclipse.webp",
  );
} finally {
  await browser.close();
}
