import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright-core";

// Run against the isolated, seeded production build in CI.
const origin = "http://localhost:3278";
const account = { email: `search-${randomUUID()}@example.test`, password: randomUUID() };
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.route("**/*", route => route.request().resourceType() === "image" ? route.abort() : route.continue());
  const signup = await page.request.post(`${origin}/api/auth`, { data: { action: "signup", ...account } });
  assert.ok(signup.ok(), `Test signup failed with ${signup.status()}`);

  const input = page.getByPlaceholder("Search by book title or author");
  const button = name => page.getByRole("button", { name, exact: true });
  const fullText = page.getByRole("checkbox", { name: "Full text available" });
  const params = () => Object.fromEntries(new URL(page.url()).searchParams);
  const results = () => page.locator("main .grid").first().locator("img").evaluateAll(images => images.map(img => img.alt));
  const genre = "Children's & YA";
  const filters = { q: "the", audience: "children", subject: genre, fullText: "1" };

  await page.goto(`${origin}/search`);
  await input.pressSequentially(filters.q);
  await button("Children").click();
  await button(genre).click();
  await fullText.check();
  await page.getByText(/^Showing 1-24 of /).waitFor();
  assert.deepEqual(params(), filters);
  const first = await results();
  await button("Next").click();
  await page.getByText(/^Showing 25-48 of /).waitFor();
  const shared = page.url();
  const second = await results();
  assert.equal(second.length, 24);
  assert.ok(second.every(title => !first.includes(title)));

  async function verifySharedPage() {
    await page.getByText(/^Showing 25-48 of /).waitFor();
    assert.deepEqual(params(), { ...filters, page: "2" });
    assert.equal(await input.inputValue(), filters.q);
    for (const label of ["Children", genre]) assert.equal(await button(label).getAttribute("aria-pressed"), "true");
    assert.ok(await fullText.isChecked());
    assert.deepEqual(await results(), second);
  }

  await page.reload();
  await verifySharedPage();
  await button("Previous").click();
  await page.getByText(/^Showing 1-24 of /).waitFor();
  assert.deepEqual(params(), filters);
  assert.deepEqual(await results(), first);
  await page.goBack();
  await verifySharedPage();
  await fullText.uncheck();
  await page.waitForURL(url => !url.searchParams.has("page") && !url.searchParams.has("fullText"));
  await page.goBack();
  await verifySharedPage();
  await page.goForward();
  await page.getByText(/^Showing 1-24 of /).waitFor();
  assert.equal(await fullText.isChecked(), false);

  // A signed-out visitor should reach the same books after signing in.
  await page.context().clearCookies();
  await page.goto(shared);
  assert.equal(params().redirect, shared.slice(origin.length));
  await page.locator('input[type="email"]:visible').fill(account.email);
  await page.locator('input[type="password"]:visible').fill(account.password);
  await page.locator('button[type="submit"]:visible').click();
  await verifySharedPage();

  await input.fill("no results & + #");
  assert.deepEqual(params(), { ...filters, q: "no results & + #" });
  await button("Clear Filters & Show All Books").waitFor();
  await page.goBack();
  await verifySharedPage();
  await page.goForward();
  await button("Clear Filters & Show All Books").waitFor();
  assert.equal(await input.inputValue(), "no results & + #");
  await button("Clear Filters & Show All Books").click();
  await page.getByText(/^Showing 1-24 of /).waitFor();
  assert.deepEqual(params(), {});
  assert.equal(await input.inputValue(), "");
  assert.equal(await fullText.isChecked(), false);

  await page.goto(`${origin}/search?page=-3`);
  await page.getByText(/^Showing 1-24 of /).waitFor();
  assert.deepEqual(params(), {});
  await page.goto(`${origin}/search?q=the&page=9999`);
  await page.getByText(/^Showing \d+-\d+ of /).waitFor();
  assert.ok(await button("Next").isDisabled());
  const lastPage = (await page.locator('nav[aria-label="Search result pages"]').innerText()).match(/of (\d+)/)[1];
  assert.deepEqual(params(), { q: "the", page: lastPage });
  console.log("Search links, refresh, history, sign-in, filter reset and page bounds passed.");

  // Search uses the first result as its reference book. Its explanation should
  // agree with the one on that book's own page.
  for (const path of ["/search?q=Pride+and+Prejudice", "/book/pride-and-prejudice"]) {
    await page.goto(origin + path);
    const heading = page.getByRole("heading", { name: "Similar Books", exact: true });
    await heading.waitFor();
    const section = page.locator("section").filter({ has: heading });
    const copy = await section.innerText();
    assert.match(copy, /automatically.*Pride and Prejudice/i);
    assert.doesNotMatch(copy, /hand[- ]matched|readers also enjoyed/i);
    assert.ok(await section.locator('a[href="/book/sense-and-sensibility"]').count());
  }
  await page.goto(origin);
  await page.getByRole("heading", { name: "Books to Get You Started" }).waitFor();
  console.log("Book, search and starter recommendation labels passed.");
} finally {
  await browser.close();
}
