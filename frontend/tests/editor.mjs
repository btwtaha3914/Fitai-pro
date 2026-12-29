import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({
    baseURL: "http://127.0.0.1:3100",
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(14000);
  const name = process.env.QA_NAME;
  const field = (k) => p.locator(".adminLib [name=" + k + "]");
  const click = (label) =>
    p.getByRole("button", { name: label, exact: true }).click();
  const open = async () => {
    await p.locator(".adminLib summary").click();
    await p.locator(".adminLib fieldset:enabled").waitFor();
  };
  const submit = async (label) => {
    const response = p.waitForResponse(
      (r) =>
        r.url().includes("/admin/exercises") &&
        ["PUT", "DELETE", "POST"].includes(r.request().method()),
    );
    const loaded = p.waitForEvent("domcontentloaded").catch(() => false);
    response.catch(() => {});
    await click(label);
    console.log(label, "submitted");
    const r = await response;
    console.log(r.status());
    assert(r.ok(), String(r.status()));
    const data = await r.json().catch(() => null);
    await loaded;
    return (
      data ||
      (
        await (
          await p.request.get("/api/v1/exercises?q=" + encodeURIComponent(name))
        ).json()
      ).items[0]
    );
  };
  await p.goto("/login");
  await p.getByLabel("Email", { exact: true }).fill(process.env.QA_EMAIL);
  await p.getByLabel("Password", { exact: true }).fill(process.env.QA_PASS);
  await p.locator("form .btn").click();
  await p.waitForURL("**/dashboard");
  await p.goto("/dashboard/exercise-library", { waitUntil: "domcontentloaded" });
  await open();
  for (const [k, v] of Object.entries({
    name,
    primary: "Core",
    category: "Test",
    equipment: "Bodyweight",
    description: "QA example",
    steps: "Set up\nReturn",
    mistakes: "Losing alignment",
    safety: "Use a clear area",
    youtube: "3QZlgJ40LfU",
    title: "Forearm plank",
    channel: "Hospital for Special Surgery",
  }))
    await field(k).fill(v);
  const { id } = await submit("Create exercise");
  await open();
  await p.getByLabel("Edit exercise").selectOption(String(id));
  await p.getByText("Edit " + name, { exact: true }).waitFor();
  await field("category").fill("Trial");
  await submit("Save exercise");
  await p
    .locator(".libraryFilters select[aria-label=Category]")
    .selectOption("Trial");
  await p.locator(".exercise").filter({ hasText: name }).click();
  await p.locator("dialog").getByText("Losing alignment").waitFor();
  await click("Close");
  await open();
  await p.getByLabel("Edit exercise").selectOption(String(id));
  p.once("dialog", (d) => d.accept());
  await submit("Delete exercise");
  await open();
  await submit("Restore");
  console.log("Admin create, categorize, detail, archive and restore passed");
} finally {
  await browser.close();
}
