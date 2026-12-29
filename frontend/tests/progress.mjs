import { chromium } from "playwright";
import { member } from "./member.mjs";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import sharp from "sharp";
const browser = await chromium.launch({ channel: "msedge" });
const origin = "http://127.0.0.1:3100";
const p = await browser.newPage({
  baseURL: origin,
  viewport: { width: 1440, height: 960 },
  reducedMotion: "reduce",
});
const errors = [];
let post;
try {
  await member(p);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400 && r.url().startsWith(origin))
      errors.push(r.status() + " " + r.url());
  });
  p.setDefaultTimeout(12000);
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const check = async () =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      p.url(),
    );
  assert(
    (
      await p.request.put("/api/v1/plan", {
        headers: { origin },
        data: { name: "Private session", moves: [{ id: 4, sets: 1, reps: 8 }] },
      })
    ).ok(),
  );
  await p.goto("/dashboard/live-workout");
  await p.getByLabel("Load (kg, optional)").fill("8.5");
  await click("Start timer");
  await click("Finish set");
  await p.getByText("Session saved", { exact: true }).waitFor();
  await p.goto("/dashboard/progress");
  await p.getByText("8.5 kg", { exact: true }).first().waitFor();
  await click("Monthly");
  await click("Generate summary");
  await p.getByText(/Last 7 days compared/).waitFor();
  assert.match(
    await p.locator(".coachBrief p").first().innerText(),
    /1 workout/,
  );
  await p.locator(".recharts-surface").first().waitFor();
  await check();
  await sharp(await p.screenshot())
    .resize(710)
    .jpeg()
    .toFile(".review/progressDesktop.jpg");
  await p.getByLabel("Value (kg)").fill("72.5");
  await click("Save measurement");
  await p.getByText("72.5 kg").waitFor();
  await p.reload();
  await p.getByText("72.5 kg").waitFor();
  await p.setViewportSize({ width: 390, height: 850 });
  await check();
  await p.screenshot({ path: ".review/progressPhone.jpg" });
  p.on("dialog", (d) => d.accept());
  await p.getByRole("button", { name: /Delete Weight/ }).click();
  await p.getByText("Measurement removed").waitFor();
  await p.getByText("Share badge").first().click();
  await p.locator(".postBox .postBadge").waitFor();
  assert.equal(
    await p.getByLabel("Attach achievement").inputValue(),
    "First finish",
  );
  const name = "Local test " + randomUUID();
  await p.getByLabel("New post").fill(name);
  console.log("publishing", name);
  await click("Publish");
  await p.getByText("Published to members", { exact: true }).waitFor();
  post = (await (await p.request.get("/api/v1/community")).json()).posts.find(
    (x) => x.content === name && x.mine,
  ).id;
  console.log("post", post);
  await p.getByText(name, { exact: true }).waitFor();
  console.log("post visible");
  const own = p.locator(".postEntry").filter({ hasText: name });
  await own.getByRole("button", { name: "Like post", exact: true }).click();
  console.log("liked");
  await p.getByRole("button", { name: "Unlike post" }).first().waitFor();
  await own.getByLabel("Write a comment").fill("Test reply");
  await own.getByRole("button", { name: "Comment", exact: true }).click();
  await own.locator(".commentLine").first().waitFor();
  console.log("commented");
  await p.reload();
  await p.locator(".commentLine").first().waitFor();
  await check();
  await p.screenshot({ path: ".review/communityPhone.jpg" });
  await own
    .getByRole("button", { name: "Delete", exact: true })
    .first()
    .click();
  await p.getByText("Deleted", { exact: true }).waitFor();
  await p.getByText(name, { exact: true }).waitFor({ state: "detached" });
  post = null;
  assert.deepEqual(errors, []);
  console.log(
    "Live load, private progress, summary, badges, measurements, posts, likes, replies, deletion, and widths passed",
  );
} finally {
  if (post)
    await p.request.delete("/api/v1/community/" + post, {
      headers: { origin },
    });
  await browser.close();
}
