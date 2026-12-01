import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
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
export async function account() {
  if (!configured()) redirect("/account");
  const db = await database();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/account");
  return { db, user };
}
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
