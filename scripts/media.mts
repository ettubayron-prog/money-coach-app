// Screenshots and demo video from sample data, against a LOCAL Supabase only.
//   npx supabase start && npm run media
// Builds the app, seeds a demo user, and writes docs/screenshots/*.png and docs/demo.mp4.
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { createClient } from "@supabase/supabase-js";
import ffmpeg from "ffmpeg-static";
import { chromium, type Locator, type Page } from "playwright";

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
const FPS = 60;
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

  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH }); // CHROME_PATH: use an installed Chrome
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

  // The tour is drawn frame by frame, not recorded live: every move is eased and nothing drops,
  // however slow the machine is. A held screen is one picture repeated.
  const filmed = await browser.newContext({ ...base, storageState, deviceScaleFactor: 2, reducedMotion: "reduce" });
  const tour = await filmed.newPage();
  const encoder = spawn(
    ffmpeg as unknown as string,
    ["-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-", "-an", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-preset", "slow", "-crf", "23", "-movflags", "+faststart", "docs/demo.mp4"],
    { stdio: ["pipe", "ignore", "ignore"] }
  );
  const encoded = new Promise<void>((resolve, reject) => {
    encoder.on("error", reject);
    encoder.on("close", (code) => (code ? reject(new Error(`ffmpeg exited with ${code}`)) : resolve()));
  });
  encoder.stdin.on("error", () => {}); // reported by "close"

  const grab = () => tour.screenshot({ type: "jpeg", quality: 95 });
  const put = async (image: Buffer, times = 1) => {
    for (let i = 0; i < times; i++) if (!encoder.stdin.write(image)) await once(encoder.stdin, "drain");
  };
  const hold = async (seconds: number) => put(await grab(), Math.round(seconds * FPS));
  const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
  // Calls draw(0..1) once per frame.
  const move = async (seconds: number, draw: (t: number) => Promise<unknown>) => {
    const frames = Math.round(seconds * FPS);
    for (let i = 1; i <= frames; i++) {
      await draw(ease(i / frames));
      await put(await grab());
    }
  };
  const scrollTo = async (target: number, seconds: number) => {
    const [from, max] = await tour.evaluate(() => [scrollY, document.documentElement.scrollHeight - innerHeight]);
    const to = Math.min(target, max);
    if (Math.abs(to - from) > 1) await move(seconds, (t) => tour.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), from + (to - from) * t));
  };
  // A finger: a soft dot that lands on the control before it reacts.
  const tap = async (target: Locator) => {
    const box = await target.boundingBox();
    if (!box) throw new Error("Nothing to tap.");
    await tour.evaluate(([x, y]) => {
      const dot = document.createElement("div");
      dot.id = "tap-dot";
      dot.style.cssText = `position:fixed;z-index:9999;left:${x - 22}px;top:${y - 22}px;width:44px;height:44px;border-radius:50%;background:rgb(0 0 0/.22);pointer-events:none;opacity:0`;
      document.body.append(dot);
    }, [box.x + box.width / 2, box.y + box.height / 2]);
    const dot = (scale: number, opacity: number) =>
      tour.evaluate(([s, o]) => {
        const el = document.getElementById("tap-dot")!;
        el.style.transform = `scale(${s})`;
        el.style.opacity = String(o);
      }, [scale, opacity]);
    await move(0.22, (t) => dot(1.5 - 0.6 * t, t));
    await move(0.16, (t) => dot(0.9 + 0.3 * t, 1 - t));
    await tour.evaluate(() => document.getElementById("tap-dot")?.remove());
  };
  // Pushes the next screen in from the right, over the old one. The tab bar stays put.
  const slideFrom = async (before: Buffer, seconds = 0.45, back = false) => {
    const after = await grab();
    await tour.evaluate(async ([a, b]) => {
      const bar = document.querySelector("nav.fixed")?.getBoundingClientRect().height ?? 0;
      const box = document.createElement("div");
      box.id = "slide";
      box.style.cssText = `position:fixed;z-index:9999;inset:0 0 ${bar}px 0;overflow:hidden;background:#000`;
      for (const src of [a, b]) {
        const img = new Image();
        img.src = src;
        img.style.cssText = "position:absolute;left:0;top:0;width:100vw;height:100vh;max-width:none";
        await img.decode();
        box.append(img);
      }
      document.body.append(box);
    }, [before, after].map((x) => `data:image/jpeg;base64,${x.toString("base64")}`));
    await move(seconds, (t) =>
      tour.evaluate(([k, dir]) => {
        const [a, b] = document.getElementById("slide")!.children as unknown as HTMLElement[];
        a.style.transform = `translateX(${-28 * k * dir}%)`;
        a.style.opacity = String(1 - 0.25 * k);
        b.style.transform = `translateX(${100 * (1 - k) * dir}%)`;
      }, [t, back ? -1 : 1])
    );
    await tour.evaluate(() => document.getElementById("slide")?.remove());
  };
  const go = async (path: string, back = false) => {
    const before = await grab();
    await open(tour, path);
    await slideFrom(before, 0.45, back);
  };
  // Lets a change on the same screen fade in instead of popping.
  const fade = async (change: () => Promise<unknown>, seconds = 0.25) => {
    const before = await grab();
    await change();
    await tour.evaluate(async (src) => {
      const img = new Image();
      img.id = "fade";
      img.src = src;
      img.style.cssText = "position:fixed;z-index:9999;left:0;top:0;width:100vw;height:100vh;max-width:none;pointer-events:none";
      await img.decode();
      document.body.append(img);
    }, `data:image/jpeg;base64,${before.toString("base64")}`);
    await move(seconds, (t) => tour.evaluate((o) => (document.getElementById("fade")!.style.opacity = String(o)), 1 - t));
    await tour.evaluate(() => document.getElementById("fade")?.remove());
  };
  const type = async (target: Locator, text: string) => {
    await target.focus();
    for (const letter of text) {
      await tour.keyboard.type(letter);
      await hold(0.09);
    }
  };

  // Opens and ends on Home, and melts back into the first frame, so the loop has no jump.
  await open(tour, "/");
  const start = await grab();
  await hold(2.4);
  await scrollTo(420, 1.3);
  await hold(1);
  await scrollTo(0, 1);
  await hold(0.3);

  await tap(tour.locator('nav.fixed a[href="/add"]'));
  await go("/add");
  await hold(0.6);
  const details = tour.getByText("Or fill in the details");
  await tap(details);
  await fade(() => details.click());
  await type(tour.locator('input[name="amount"]'), "12");
  await type(tour.locator("#description"), "Chipotle");
  await fade(() => choose(tour, "category_id", "Eating out"));
  await hold(0.5);
  const save = tour.getByRole("button", { name: "Save", exact: true });
  await tap(save);
  await fade(async () => {
    await save.click();
    await tour.getByText(/^Saved \$12/).waitFor();
  });
  await hold(1.4);

  await go("/import");
  await hold(0.6);
  await fade(() => chooseSample(tour), 0.35);
  await hold(1.2);
  await scrollTo(360, 1.2);
  await hold(1.2);

  await go("/credit");
  await hold(1.6);
  await scrollTo(760, 2.2);
  await hold(1.2);

  await go("/calendar");
  await hold(2);

  await go("/goals");
  await hold(2);

  // The $12 lunch is now in the number.
  await go("/", true);
  await hold(1.8);
  await tour.evaluate(async (src) => {
    const img = new Image();
    img.id = "loop";
    img.src = src;
    img.style.cssText = "position:fixed;z-index:9999;left:0;top:0;width:100vw;height:100vh;max-width:none;opacity:0";
    await img.decode();
    document.body.append(img);
  }, `data:image/jpeg;base64,${start.toString("base64")}`);
  await move(0.5, (t) => tour.evaluate((o) => (document.getElementById("loop")!.style.opacity = String(o)), t));
  await filmed.close();
  await browser.close();
  encoder.stdin.end();
  await encoded;
  console.log("Wrote docs/screenshots and docs/demo.mp4");
} finally {
  process.kill(-server.pid!);
}
