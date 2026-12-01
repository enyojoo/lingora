import "server-only";
import { cache } from "react";
import { account } from "./db/server";

export type WorkspaceState = {
  space: string;
  owner: boolean;
  native: "en" | "ru" | null;
  partner: { name: string | null; native: "en" | "ru" | null; email?: string | null; joined?: string | null; online?: boolean; lastSeen?: string | null; lastSignIn?: string | null; avatar?: string | null } | null;
  pending: { email: string; expires_at: string } | null;
  activeTeacher: string | null;
  role: "teach" | "learn" | null;
  journey: string | null;
  journeys: { id: string; teacher: boolean; target: string }[];
};

/** The signed-in person's workspace; created on first visit (anyone who signs up owns one). */
export const getWorkspace = cache(async () => {
  const { db, user } = await account();
  let missing = false;
  const read = async () => {
    const { data, error } = await db.rpc("workspace_state");
    // PGRST202: the pairing migration has not been applied to this database yet.
    if (error?.code === "PGRST202") {
      missing = true;
      return null;
    }
    if (error) throw Error("Could not load workspace");
    return data as WorkspaceState | null;
  };
  let state = await read();
  if (missing) return { db, user, state: null as WorkspaceState | null, missing };
  if (!state) {
    const native = user.user_metadata?.native_lang;
    const { error } = await db.rpc("ensure_workspace", {
      native: native === "en" || native === "ru" ? native : null,
    });
    if (error) throw Error("Could not create workspace");
    // The name given at sign-up is how the partner will see this person.
    const name = String(user.user_metadata?.display_name ?? "").trim().slice(0, 80);
    if (name)
      await db.from("profiles").update({ display_name: name, preferred_address: name }).eq("id", user.id);
    state = await read();
  }
  return { db, user, state, missing };
});

/** Layout and dashboard share this read within the current React server render. It runs alongside the workspace read, not after it. */
export const getWorkspaceProfile = cache(async () => {
  const { db, user } = await account();
  const read = () =>
    db.from("profiles")
      .select("mode,theme,display_name,preferred_address,preferred_minutes,review_timezone")
      .eq("id", user.id)
      .maybeSingle();
  const [profile] = await Promise.all([read(), getWorkspace()]);
  // A brand-new account gets its name copied into the profile while the workspace is created: read again once.
  if (!profile.data?.display_name && String(user.user_metadata?.display_name ?? "").trim()) return read();
  return profile;
});

/** One-hour signed links for private profile photos. Missing or unreadable photos are simply omitted. */
export async function signedPhotos(
  db: Awaited<ReturnType<typeof getWorkspace>>["db"],
  paths: (string | null | undefined)[]
) {
  const wanted = paths.filter((p): p is string => Boolean(p));
  const urls = new Map<string, string>();
  if (!wanted.length) return urls;
  const { data } = await db.storage.from("profile-photos").createSignedUrls(wanted, 3600);
  for (const item of data ?? []) if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
  return urls;
}
