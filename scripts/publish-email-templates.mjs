/**
 * Push invite/recovery HTML to a linked hosted Supabase project.
 * Requires: SUPABASE_ACCESS_TOKEN (personal access token) and SUPABASE_PROJECT_REF.
 * Run `npm run email:templates` first.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ref = process.env.SUPABASE_PROJECT_REF;
const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!ref || !token) {
  console.error(
    "Set SUPABASE_PROJECT_REF and SUPABASE_ACCESS_TOKEN, then re-run."
  );
  process.exit(1);
}

const dir = join(dirname(fileURLToPath(import.meta.url)), "../supabase/templates");
const invite = readFileSync(join(dir, "invite.html"), "utf8");
const recovery = readFileSync(join(dir, "recovery.html"), "utf8");
const confirmation = readFileSync(join(dir, "confirmation.html"), "utf8");

const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, {
  method: "PATCH",
  headers: {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    mailer_subjects_invite: "Lingora · Приглашение / Invitation",
    mailer_subjects_recovery: "Lingora · Восстановление / Recovery",
    mailer_subjects_confirmation: "Lingora · Подтвердите почту / Confirm your email",
    mailer_templates_confirmation_content: confirmation,
    mailer_templates_invite_content: invite,
    mailer_templates_recovery_content: recovery,
  }),
});

if (!res.ok) {
  console.error("Publish failed", res.status, await res.text());
  process.exit(1);
}
console.log("Published invite and recovery templates to project", ref);