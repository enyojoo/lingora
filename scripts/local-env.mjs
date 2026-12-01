import { execFileSync } from "node:child_process";
import { writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
// The CLI returns development secrets. Never echo them to the terminal.
const local = JSON.parse(
  execFileSync(
    resolve("node_modules/.bin/supabase"),
    ["status", "--env", "--output-format", "json"],
    { encoding: "utf8" }
  )
);
if (!["localhost", "127.0.0.1"].includes(new URL(local.API_URL).hostname))
  throw Error("Expected a loopback Supabase stack");
if (!existsSync(".env.local")) {
  writeFileSync(
    ".env.local",
    [
      "NEXT_PUBLIC_SUPABASE_URL=" + local.API_URL,
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=" + local.PUBLISHABLE_KEY,
      "LINGORA_SITE_URL=http://127.0.0.1:3000",
      "",
    ].join("\n"),
    { mode: 0o600, flag: "wx" }
  );
}
writeFileSync(
  ".lingora-test-runtime.json",
  JSON.stringify({
    API_URL: local.API_URL,
    PUBLISHABLE_KEY: local.PUBLISHABLE_KEY,
    SECRET_KEY: local.SECRET_KEY,
    MAILPIT_URL: local.MAILPIT_URL,
  }),
  { mode: 0o600 }
);
console.log(
  "Local test configuration ready. Existing .env.local preferences are preserved."
);
