// The real app must never open without a login, whatever DEMO says at run time.
// Build the normal app first (npm run build), then: npm run test:auth
import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { readdirSync } from "node:fs";
import { after, before, describe, it } from "node:test";

const FAKE = { NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", NEXT_PUBLIC_SUPABASE_ANON_KEY: "ci-anon-key", CRON_SECRET: "ci-cron-secret" };
const ID = "00000000-0000-4000-8000-000000000001";
const PUBLIC = new Set(["/login", "/auth/callback", "/icon", "/apple-icon", "/manifest.webmanifest", "/share.png"]);

// Every page and API route, read from the app folder so a new one can't be missed.
const routes = readdirSync("app", { recursive: true, encoding: "utf8" })
  .filter((f) => /(^|\/)(page\.tsx|route\.ts)$/.test(f))
  .map((f) => "/" + f.replace(/(^|\/)(page\.tsx|route\.ts)$/, "").replace(/\([^)]*\)\/?/g, "").replace(/\[[^\]]+\]/g, ID))
  .map((r) => r.replace(/\/$/, "") || "/");

for (const [index, demo] of ["", "1"].entries()) {
  describe(`with DEMO=${demo || "unset"}`, () => {
    const url = `http://localhost:${3401 + index}`;
    let server: ChildProcess;
    before(async () => {
      server = spawn("npx", ["next", "start", "-p", String(3401 + index)], { env: { ...process.env, ...FAKE, DEMO: demo }, detached: true, stdio: "ignore" });
      // With DEMO=1 next.config refuses to start next to keys, which is also a pass.
      for (let i = 0; i < 50; i++) {
        if (server.exitCode !== null || (await fetch(`${url}/login`).then(() => true, () => false))) break;
        await new Promise((r) => setTimeout(r, 200));
      }
    });
    after(() => {
      if (server.pid && server.exitCode === null) process.kill(-server.pid);
    });

    it("shows no share image or link preview tags", async (t) => {
      const login = await fetch(`${url}/login`).catch(() => null);
      if (login === null) return t.skip("this server does not start");
      assert.doesNotMatch(await login.text(), /og:|twitter:|Live demo/);
      assert.equal((await fetch(`${url}/share.png`)).status, 404);
    });

    for (const route of routes.filter((r) => !PUBLIC.has(r))) {
      it(`${route} stays closed`, async () => {
        const res = await fetch(url + route, { redirect: "manual" }).catch(() => null);
        if (res === null) {
          assert.equal(demo, "1", "the normal server should be up");
          return;
        }
        if (route.startsWith("/api/")) assert.ok([401, 404].includes(res.status), `${route} answered ${res.status}`);
        else {
          assert.equal(res.status, 307);
          assert.equal(new URL(res.headers.get("location")!, url).pathname, "/login");
        }
      });
    }
  });
}

it("refuses to build the demo next to a real key", () => {
  const build = spawnSync("npx", ["next", "build"], { env: { ...process.env, ...FAKE, DEMO: "1" }, encoding: "utf8" });
  assert.notEqual(build.status, 0);
  assert.match(build.stdout + build.stderr, /The demo takes no secrets/);
});
