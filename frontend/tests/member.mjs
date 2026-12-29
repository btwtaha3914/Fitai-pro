import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
export async function member(page) {
  const origin = process.env.TEST_URL || "http://127.0.0.1:3100";
  const response = await page.request.post("/api/v1/register", {
    headers: { origin },
    data: {
      name: "Browser Test",
      experience: "Beginner",
      email: randomUUID() + "@example.com",
      password: randomUUID(),
    },
  });
  assert.equal(response.status(), 201);
}
