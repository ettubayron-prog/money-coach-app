// Screenshots and demo video from sample data, against a LOCAL Supabase only.
//   npx supabase start && npm run media
// Builds the app, seeds a demo user, and writes docs/screenshots/*.png and docs/demo.mp4.
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import ffmpeg from "ffmpeg-static";
import { chromium, type Page } from "playwright";

const status = Object.fromEntries(
  execFileSync("npx", ["supabase", "status", "-o", "env"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
    .split("\n")
    .map((line) => line.match(/^(\w+)="(.*)"$/))
    .filter((m) => m !== null)
    .map((m) => [m[1], m[2]])
);
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(status.API_URL ?? "")) throw new Error("Start a local Supabase first: npx supabase start");

const PORT = 3105;
const APP = `http://localhost:${PORT}`;
const EMAIL = "demo@example.com";
// Set every key, so nothing in a .env.local file can reach this run.
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: status.ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
  NEXT_PUBLIC_APP_URL: APP,
  ALLOWED_EMAIL: EMAIL,
  ANTHROPIC_API_KEY: "",
  RESEND_API_KEY: "",
  PLAID_CLIENT_ID: "",
  PLAID_SECRET: "",
};

const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const created = await admin.auth.admin.createUser({ email: EMAIL, email_confirm: true });
if (created.error && created.error.code !== "email_exists") throw created.error;

const demo = (...args: string[]) =>
  execFileSync("node", ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "scripts/demo-data.mts", ...args], { env, stdio: "inherit" });
demo("clear", "--yes");
demo("seed");

execFileSync("npx", ["next", "build"], { env, stdio: "inherit" });
const server = spawn("npx", ["next", "start", "-p", String(PORT)], { env, stdio: "ignore", detached: true });

const viewport = { width: 390, height: 844 };
const open = async (page: Page, path: string) => {
  await page.goto(APP + path);
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(() => !document.querySelector("[data-skeleton]"));
};

// The app's own dropdown (components/select.tsx), not a native <select>.
async function choose(page: Page, id: string, option: string) {
  await page.click(`#${id}`);
  await page.getByRole("option", { name: option }).click();
}

async function chooseSample(page: Page) {
  await choose(page, "import_account", "Chase card (demo)");
  await page.setInputFiles("input[type=file]", "samples/chase-credit-card-sample.csv");
  await page.getByRole("button", { name: "Check for duplicates" }).click();
  await page.getByRole("button", { name: "Check for duplicates" }).waitFor({ state: "hidden" });
}

try {
  for (let i = 0; ; i++) {
    if (await fetch(`${APP}/login`).then((r) => r.ok, () => false)) break;
    if (i > 60) throw new Error("The app did not start.");
    await new Promise((r) => setTimeout(r, 500));
  }

  const browser = await chromium.launch();
  const base = { viewport, locale: "en-US", timezoneId: "America/New_York", colorScheme: "light" as const };

  // Log in with a one-time token instead of an email.
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email: EMAIL });
  if (link.error) throw link.error;
  const login = await browser.newContext(base);
  const first = await login.newPage();
  await first.goto(`${APP}/auth/callback?token_hash=${link.data.properties.hashed_token}&type=magiclink`);
  if (new URL(first.url()).pathname !== "/") throw new Error("Demo login failed.");
  const storageState = await login.storageState();
  await login.close();

  const still = await browser.newContext({ ...base, storageState, deviceScaleFactor: 2, reducedMotion: "reduce" });
  const page = await still.newPage();
  const shot = (name: string) => page.screenshot({ path: `docs/screenshots/${name}.png` });
  await open(page, "/");
  await shot("home");
  await open(page, "/add");
  await page.fill("#quick", "12 chipotle credit");
  await shot("quick-add");
  await open(page, "/import");
  await chooseSample(page);
  await shot("import");
  for (const [name, path] of [["credit-goals", "/credit"], ["calendar", "/calendar"], ["goals", "/goals"]]) {
    await open(page, path);
    await shot(name);
  }
  await still.close();

  const dir = mkdtempSync(join(tmpdir(), "media-"));
  const filmed = await browser.newContext({ ...base, storageState, recordVideo: { dir, size: viewport } });
  const tour = await filmed.newPage();
  const pause = (seconds: number) => tour.waitForTimeout(seconds * 1000);
  const scroll = async (times: number) => {
    for (let i = 0; i < times; i++) {
      await tour.mouse.wheel(0, 320);
      await pause(1.2);
    }
  };
  await open(tour, "/");
  await pause(3);
  await scroll(2);
  await open(tour, "/add");
  await pause(1);
  await tour.getByText("Or fill in the details").click();
  await tour.locator('input[name="amount"]').pressSequentially("12", { delay: 150 });
  await tour.fill("#description", "Chipotle");
  await choose(tour, "category_id", "Eating out");
  await tour.getByRole("button", { name: "Save", exact: true }).click();
  await tour.getByText(/^Saved \$12/).scrollIntoViewIfNeeded();
  await pause(3);
  await open(tour, "/import");
  await pause(1);
  await chooseSample(tour);
  await pause(2);
  await scroll(2);
  await open(tour, "/credit");
  await pause(2);
  await scroll(4);
  await open(tour, "/calendar");
  await pause(3);
  await open(tour, "/goals");
  await pause(3);
  const video = tour.video()!;
  await filmed.close();
  await browser.close();

  execFileSync(ffmpeg as unknown as string, ["-y", "-i", await video.path(), "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "28", "-movflags", "+faststart", "docs/demo.mp4"], { stdio: "ignore" });
  console.log("Wrote docs/screenshots and docs/demo.mp4");
} finally {
  process.kill(-server.pid!);
}
