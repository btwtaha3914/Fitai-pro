import { member } from "./member.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge" });
try {
  const p = await browser.newPage({ baseURL: "http://127.0.0.1:3100" });
  await p.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        this.onresult({ results: [[{ transcript: "Meal ideas" }]] });
        setTimeout(() => this.onend(), 50);
      }
      abort() {}
    };
    window.speechSynthesis.speak = (line) => {
      window.spoken = line.text;
      line.onstart();
      line.onend();
    };
  });
  await member(p);
  await p.goto("/dashboard/ai-fitness-coach");
  await p.getByLabel("Dictate question").click();
  assert.equal(
    await p.getByLabel("Message the coach").inputValue(),
    "Meal ideas",
  );
  assert.equal(await p.locator(".answer").count(), 0);
  await p.getByText("Read aloud off").click();
  await p.getByLabel("Send question").click();
  await p.waitForFunction(() => window.spoken?.includes("Breakfast"));
  p.on("dialog", (d) => d.accept());
  await p.getByLabel("Clear conversation").click();
  await p.locator(".greeting").waitFor();
  console.log(
    "Simulated dictation, manual send, spoken reply and clearing passed",
  );
} finally {
  await browser.close();
}
