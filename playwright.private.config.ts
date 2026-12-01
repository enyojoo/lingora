import { defineConfig } from "@playwright/test";
import { readFileSync } from "node:fs";
const local = JSON.parse(
  readFileSync(
    process.env.LINGORA_TEST_RUNTIME || ".lingora-test-runtime.json",
    "utf8"
  )
);
if (!["localhost", "127.0.0.1"].includes(new URL(local.API_URL).hostname))
  throw Error("Local synthetic fixtures require loopback Supabase");
export default defineConfig({
  testDir: "./tests/private",
  timeout: 180000,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:3219",
    channel: process.env.LINGORA_BROWSER_CHANNEL,
  },
  webServer: {
    command: "npm start -- -p 3219",
    url: "http://127.0.0.1:3219",
    reuseExistingServer: false,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: local.API_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: local.PUBLISHABLE_KEY,
      LINGORA_SITE_URL: "http://127.0.0.1:3219",
    },
  },
});
