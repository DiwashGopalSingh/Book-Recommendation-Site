import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";

const origin = "http://localhost:3278";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(15000);
  await page.route("**/*", route => route.request().resourceType() === "image" ? route.abort() : route.continue());
  const button = name => page.getByRole("button", { name, exact: true });
  const email = randomUUID() + "@example.test";
  const password = randomUUID();
  const next = randomUUID();
  const recovery = page.locator("code");
  const savedCode = async () => {
    const code = await recovery.innerText();
    assert.match(code, /^[A-F0-9-]{39}$/);
    assert.equal(await page.evaluate(value => JSON.stringify(localStorage).includes(value), code), false);
    return code;
  };

  await page.goto(origin + "/login");
  await page.getByText("Forgot password?").waitFor();
  await page.getByText(/Don't have an account/).click();
  await page.locator("#name").fill("Test Reader");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator('button[type="submit"]').click();
  const initial = await savedCode();
  await button("I’ve saved my code").click();
  await page.getByRole("link", { name: "Manage password recovery" }).click();
  await page.getByLabel("Current password").fill(password);
  await button("Generate new code").click();
  const code = await savedCode();
  assert.notEqual(initial, code);
  await page.request.delete(origin + "/api/auth");

  await page.goto(origin);
  await page.getByRole("link", { name: "Forgot password?" }).click();
  const useCode = button("Use a recovery code");
  await page.getByLabel("Email address").waitFor();
  if (await useCode.isVisible()) await useCode.click();
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Recovery code", { exact: true }).fill(code);
  await page.locator('[name="password"]').fill(next);
  await page.locator('[name="confirm"]').fill(password);
  await button("Reset password").click();
  await page.getByText("The passwords do not match.").waitFor();
  await page.locator('[name="confirm"]').fill(next);
  await button("Reset password").click();
  assert.notEqual(await savedCode(), code);
  await button("Continue to sign in").click();
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(next);
  await page.locator('button[type="submit"]').click();
  await page.getByRole("link", { name: "Manage password recovery" }).waitFor();
  assert.equal((await (await page.request.get(origin + "/api/auth")).json()).user.email, email);
  console.log("Mobile sign-up, code replacement, password recovery and sign-in passed.");
} finally {
  await browser.close();
}
