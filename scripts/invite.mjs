import { createClient } from "@supabase/supabase-js";
import { randomBytes, createHash } from "node:crypto";
// Supply the same space UUID when retrying. Secrets and addresses stay out of logs.
export async function invitePair(db, site, space, teacher, learner) {
  if (
    !teacher ||
    !learner ||
    teacher.trim().toLowerCase() === learner.trim().toLowerCase()
  )
    throw Error("Two distinct email addresses required");
  const { error } = await db
    .from("learning_spaces")
    .upsert({ id: space }, { ignoreDuplicates: true });
  if (error) throw Error("Could not initialize the space");
  for (const [seat, address] of [
    ["teacher", teacher],
    ["learner", learner],
  ]) {
    const email = address.trim().toLowerCase();
    const { data: old, error: readError } = await db
      .from("invitations")
      .select("email,redeemed_at")
      .eq("space_id", space)
      .eq("seat", seat)
      .maybeSingle();
    if (readError || (old && old.email !== email))
      throw Error("Seat belongs to another address or could not be read");
    if (old?.redeemed_at) continue;
    const ticket = randomBytes(32).toString("hex");
    const invitation = {
      space_id: space,
      seat,
      email,
      token_hash: createHash("sha256").update(ticket).digest("hex"),
      expires_at: new Date(Date.now() + 86400000).toISOString(),
    };
    const write = old
      ? await db
          .from("invitations")
          .update(invitation)
          .eq("space_id", space)
          .eq("seat", seat)
          .is("redeemed_at", null)
          .select("seat")
          .single()
      : await db.from("invitations").insert(invitation);
    if (write.error) throw Error("Could not reserve invitation seat");
    const callback = new URL("/auth/confirm", site);
    callback.searchParams.set("type", "invite");
    callback.searchParams.set("ticket", ticket);
    const result = await db.auth.admin.inviteUserByEmail(email, {
      redirectTo: callback.href,
    });
    if (result.error) {
      // Already registered invitees prove control of their address using the recovery flow.
      if (!["email_exists", "user_already_exists"].includes(result.error.code))
        throw Error("Invitation delivery failed; retry with the same space ID");
      callback.searchParams.set("type", "recovery");
      const recovery = await db.auth.resetPasswordForEmail(email, {
        redirectTo: callback.href,
      });
      if (recovery.error)
        throw Error("Could not deliver existing-account invitation");
    }
  }
}
if (
  import.meta.main ||
  (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1])
) {
  const {
    NEXT_PUBLIC_SUPABASE_URL: url,
    SUPABASE_SECRET_KEY: key,
    LINGORA_SITE_URL: site,
    LINGORA_SPACE_ID: space,
    LINGORA_TEACHER_EMAIL: teacher,
    LINGORA_LEARNER_EMAIL: learner,
  } = process.env;
  if (!url || !key || !space || !site)
    throw Error("Set the bootstrap environment documented in README");
  await invitePair(
    createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
    site,
    space,
    teacher,
    learner
  );
  console.log("Invitations processed.");
}
