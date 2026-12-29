import type { NextConfig } from "next";
import demoAliases from "./demo/aliases.json";

// DEMO=1 builds the public demo: the same app with every outside service swapped
// for a local stand-in (docs/demo-plan.md). It refuses to build next to a real key.
const demo = process.env.DEMO === "1";
const SECRETS = [
  "SUPABASE_SERVICE_ROLE_KEY", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "ANTHROPIC_API_KEY",
  "PLAID_CLIENT_ID", "PLAID_SECRET", "TOKEN_ENCRYPTION_KEY", "RESEND_API_KEY", "CRON_SECRET",
];
const found = SECRETS.filter((name) => process.env[name]);
if (demo && found.length) throw new Error(`The demo takes no secrets. Remove: ${found.join(", ")}`);

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // unzipper 0.12 (forced in package.json) requires an optional AWS package the bundler cannot resolve.
  serverExternalPackages: ["exceljs"],
  turbopack: {
    resolveAlias: demo ? demoAliases : {},
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
