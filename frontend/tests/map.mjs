import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({
    baseURL: process.env.TEST_URL || "http://127.0.0.1:3100",
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(18000);
  for (const width of [1440, 390]) {
    await p.setViewportSize({ width, height: 920 });
    await p.goto("/anatomy");
    for (const model of ["Male", "Female"]) {
      await p.getByRole("button", { name: model, exact: true }).click();
      const controls = p.locator(".bodyMap path[role=button]");
      assert.equal(await controls.count(), 24);
      for (const control of await controls.all()) {
        const name = (await control.getAttribute("aria-label"))
          .slice(7)
          .replace(" rear", "");
        await control.scrollIntoViewIfNeeded();
        const point = await control.evaluate((path) => {
          const b = path.getBoundingClientRect();
          for (let i = 0; i < 20; i++)
            for (let j = 0; j < 20; j++) {
              const x = b.x + (b.width * (((i + 10) % 20) + 0.5)) / 20,
                y = b.y + (b.height * (((j + 10) % 20) + 0.5)) / 20;
              if (document.elementFromPoint(x, y) === path) return { x, y };
            }
        });
        assert(point, "No pointer target " + name);
        await p.mouse.click(point.x, point.y);
        await p.waitForFunction(
          (n) => document.querySelector(".muscleCopy h2").textContent === n,
          name,
        );
        assert.equal(await control.getAttribute("aria-pressed"), "true");
        assert((await p.locator(".match .clip").count()) > 0, name);
      }
      console.log(width, model, "24 regions OK");
    }
    await p.getByRole("button", { name: "Select Chest", exact: true }).click();
    await p.locator(".match summary").first().click();
    await p.locator("video").evaluate((v) => v.play());
    await p.waitForFunction(
      () => document.querySelector("video").currentTime > 0.15,
    );
    await p.locator("video").evaluate((v) => v.pause());
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.screenshot({ path: "../docs/map-video-" + width + ".jpg" });
  }
} finally {
  await browser.close();
}
