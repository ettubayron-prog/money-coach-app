// The demo's main path in a real browser. Build it first: DEMO=1 npm run build
// Run with: npm run test:demo
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { after, before, test } from "node:test";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";

const PORT = 3399;
const URL_ = `http://localhost:${PORT}`;
let server: ChildProcess;
let browser: Browser;
let context: BrowserContext;
let page: Page;
let log = "";
const outside: string[] = [];
const errors: string[] = [];

before(async () => {
  server = spawn("npx", ["next", "start", "-p", String(PORT)], { env: { ...process.env, DEMO: "1" }, detached: true });
  server.stdout!.on("data", (d) => (log += d));
  server.stderr!.on("data", (d) => (log += d));
  for (let i = 0; i < 100; i++) {
    if (await fetch(URL_).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  browser = await chromium.launch();
  context = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL: URL_ });
  // No request may leave this computer.
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "localhost") return route.continue();
    outside.push(url.href);
    return route.abort();
  });
  page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
});

after(async () => {
  await browser?.close();
  if (server?.pid) process.kill(-server.pid);
});

const money = (text: string) => Number(text.replace(/[^0-9.−-]/g, "").replace("−", "-"));
async function safeToSpend() {
  await page.goto("/");
  const block = page.getByText(/^Safe to spend (this month|until payday)$/).locator("..");
  await block.getByText(/\$/).first().waitFor();
  return money((await block.innerText()).match(/-?−?\$[\d,]+\.\d\d/)![0]);
}
const near = (actual: number, wanted: number) => assert.equal(actual.toFixed(2), wanted.toFixed(2));
const activityRow = (name: string) => page.locator("li").filter({ has: page.locator("summary", { hasText: name }) }).first();

let start = 0;

test("opens on Home with no login", async () => {
  start = await safeToSpend();
  assert.ok(start > 0);
  await page.getByText("Demo with sample data").waitFor();
  assert.equal(new URL(page.url()).pathname, "/");
});

test("a shared link gets a title, a description and an image, with no login", async () => {
  const meta = (name: string) => page.locator(`meta[property="${name}"], meta[name="${name}"]`).getAttribute("content");
  assert.equal(await page.title(), "Money Coach | Live demo");
  const description = (await meta("description"))!;
  assert.ok(description.length >= 100 && description.length <= 160, `${description.length} characters`);
  assert.equal(await meta("og:description"), description);
  assert.equal(await meta("twitter:card"), "summary_large_image");
  const image = "https://money-coach-demo.vercel.app/share.png";
  assert.equal(await meta("og:image"), image);
  assert.equal(await meta("twitter:image"), image);
  const res = await fetch(`${URL_}/share.png`);
  assert.equal(res.headers.get("content-type"), "image/png");
  const png = Buffer.from(await res.arrayBuffer());
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
});

test("a one-line purchase lowers safe to spend by its amount", async () => {
  await page.goto("/add");
  await page.getByLabel("Type it the way you").fill("10.25 pizza credit");
  await page.getByRole("button", { name: "Go", exact: true }).click();
  await page.getByText(/Saved \$10\.25/).waitFor();
  near(await safeToSpend(), start - 10.25);
});

test("editing it changes the number again, and deleting it gives it back", async () => {
  await page.goto("/transactions");
  const row = activityRow("Pizza");
  await row.locator("summary").first().click();
  await row.getByText("Edit amount or name").click();
  await row.getByLabel("Amount").fill("12.50");
  await row.getByRole("button", { name: "Save", exact: true }).click();
  await row.getByText("$12.50").first().waitFor();
  near(await safeToSpend(), start - 12.5);

  await page.goto("/transactions");
  await activityRow("Pizza").locator("summary").first().click();
  await page.getByRole("button", { name: "Delete Pizza" }).click();
  await page.getByRole("button", { name: "Delete Pizza" }).waitFor({ state: "detached" });
  near(await safeToSpend(), start);
});

test("a category can be changed", async () => {
  await page.goto("/transactions");
  const row = activityRow("Uniqlo");
  await row.locator("summary").first().click();
  await row.getByRole("button", { name: /Category for/ }).or(row.getByRole("combobox", { name: /Category for/ })).first().click();
  await page.getByRole("option", { name: "Fun" }).click();
  await row.locator("summary").first().getByText(/Fun/).waitFor();
});

test("a sample file imports with a preview, and undo takes it back", async () => {
  await page.goto("/import");
  await page.getByRole("button", { name: "Sample card file" }).click();
  await page.getByRole("button", { name: "Check for duplicates" }).click();
  await page.getByRole("button", { name: /^Save \d+$/ }).click();
  await page.getByText(/Saved \d+ transactions/).waitFor();
  await page.goto("/transactions?q=Netflix");
  await page.getByText("Netflix").first().waitFor();

  await page.goto("/import");
  await page.getByRole("button", { name: "Undo" }).first().click();
  await page.getByText("sample-card.csv").waitFor({ state: "detached" });
  await page.goto("/transactions?q=Netflix");
  await page.getByText("Nothing matches.").waitFor();
  near(await safeToSpend(), start);
});

test("a bill can be marked paid, a goal added and a payoff worked out", async () => {
  await page.goto("/calendar");
  const before_ = await page.locator("main").innerText();
  await page.getByText(/^Mark paid or delete/).click();
  await page.getByRole("button", { name: /^Mark .* paid$/ }).first().click();
  await page.waitForFunction((t) => document.querySelector("main")!.innerText !== t, before_);

  await page.goto("/goals");
  await page.getByLabel("What for?").fill("Concert tickets");
  await page.getByLabel("Target", { exact: true }).fill("150");
  await page.getByLabel(/By when|Date/).first().fill(new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10));
  await page.getByRole("button", { name: /Add goal|Save goal|Create goal/i }).click();
  await page.getByText("Concert tickets").first().waitFor();

  await page.goto("/card");
  await page.getByLabel("If I pay each month").fill("25");
  await page.getByLabel("I owe").fill("200");
  await page.getByLabel("APR %").fill("0");
  await page.getByText("8 months").waitFor();
});

test("a student price shows with its yearly difference, and Not for me hides it for good", async () => {
  await page.goto("/savings");
  await page.getByText("$72.00/yr").first().waitFor();
  await page.getByRole("button", { name: /^Not for me: Spotify/ }).click();
  await page.getByText(/Spotify: Premium Student/).first().waitFor({ state: "detached" });
  await page.reload();
  await page.getByRole("heading", { name: "Offers catalog" }).waitFor();
  assert.equal(await page.getByText(/Spotify: Premium Student/).count(), 0);
});

test("Reset demo brings the sample data back", async () => {
  await page.goto("/add");
  await page.getByLabel("Type it the way you").fill("20 pizza credit");
  await page.getByRole("button", { name: "Go", exact: true }).click();
  await page.getByText(/Saved \$20\.00/).waitFor();
  await page.getByRole("button", { name: "Reset demo" }).click();
  await page.waitForURL(`${URL_}/`);
  near(await safeToSpend(), start);
  await page.goto("/goals");
  assert.equal(await page.getByText("Concert tickets").count(), 0);
});

test("two visitors don't see each other's changes", async () => {
  await page.goto("/add");
  await page.getByLabel("Type it the way you").fill("15 pizza credit");
  await page.getByRole("button", { name: "Go", exact: true }).click();
  await page.getByText(/Saved \$15\.00/).waitFor();
  const other = await browser.newContext({ baseURL: URL_ });
  const theirs = await other.newPage();
  await theirs.goto("/transactions?q=Pizza&month=");
  assert.equal(await theirs.getByRole("button", { name: "Delete Pizza", exact: true }).count(), 0);
  await other.close();
});

test("still loads when the browser blocks cookies and storage", async () => {
  const locked = await browser.newContext({ baseURL: URL_, viewport: { width: 390, height: 844 } });
  await locked.addInitScript(() => {
    Object.defineProperty(Document.prototype, "cookie", { get: () => "", set: () => {} });
    Object.defineProperty(window, "localStorage", { get: () => { throw new Error("blocked"); } });
  });
  const theirs = await locked.newPage();
  const crashed: string[] = [];
  theirs.on("pageerror", (e) => crashed.push(e.message));
  await theirs.goto("/settings");
  await theirs.getByText("Your browser blocks cookies").waitFor();
  await theirs.getByRole("radio", { name: "Dark" }).click();
  assert.deepEqual(crashed, []);
  await locked.close();
});

test("nothing left the computer and nothing crashed", () => {
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
  assert.doesNotMatch(log, /doesn't call|⨯|Error:/);
});
