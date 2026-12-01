import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
export function configured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  );
}
export async function database() {
  const jar = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => jar.getAll(),
        setAll(items) {
          // Proxy refreshes tokens on requests rendered by read-only Server Components.
          try {
            for (const { name, value, options } of items)
              jar.set(name, value, options);
          } catch {}
        },
      },
    }
  );
}
export type SessionUser = {
  id: string;
  email: string | null;
  user_metadata: { native_lang?: string; display_name?: string };
};

/** Verifies the session. Asymmetric keys are checked locally; a symmetric secret falls back to one Auth request. */
export async function sessionUser() {
  const db = await database();
  const { data, error } = await db.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;
  const meta = claims.user_metadata;
  const record = meta && typeof meta === "object" ? meta : {};
  return {
    db,
    user: {
      id: String(claims.sub),
      email: typeof claims.email === "string" ? claims.email : null,
      user_metadata: record as SessionUser["user_metadata"],
    } satisfies SessionUser,
  };
}

/** One verified session per server render: layout and page share it instead of each checking again. */
export const account = cache(async () => {
  if (!configured()) redirect("/account");
  const session = await sessionUser();
  if (!session) redirect("/account");
  return session;
});
export async function journeyContext(id: string) {
  const { db, user } = await account();
  const { data: j, error } = await db
    .from("learning_journeys")
    .select("id,space_id,teacher_id,learner_id,source_lang")
    .eq("id", id)
    .maybeSingle();
  if (error || !j) return null;
  return {
    db,
    user,
    journey: j,
    teacher: j.teacher_id === user.id,
    /** en→ru journeys teach Russian: lessons are en-ru-NNN. */
    reversed: j.source_lang === "en",
  };
}
