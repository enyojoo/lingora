"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { database } from "../../lib/db/server";
import { parseStoredMode, UI_MODE_COOKIE } from "../../lib/locale";
import { safeNext, ticketPattern } from "../../lib/next-path";
import { emptyAuth, type AuthState } from "./auth-state";
const site = () => process.env.LINGORA_SITE_URL || "http://127.0.0.1:3000";
const string = (form: FormData, key: string) => String(form.get(key) ?? "");
const limited = (error: { status?: number; code?: string }) =>
  error.status === 429 || /rate_limit/.test(error.code ?? "");

export async function signIn(prev: AuthState, form: FormData): Promise<AuthState> {
  const db = await database();
  const email = string(form, "email").trim();
  const { error } = await db.auth.signInWithPassword({ email, password: string(form, "password") });
  const next = safeNext(string(form, "next"));
  if (!error) redirect(next);
  return { ...emptyAuth, n: prev.n + 1, email, error: limited(error) ? "limited" : error.status && error.status >= 500 ? "failed" : "denied" };
}
export async function signUp(prev: AuthState, form: FormData): Promise<AuthState> {
  const db = await database();
  const next = safeNext(string(form, "next"));
  const native = string(form, "native");
  const here = "/account/new?next=" + encodeURIComponent(next);
  const password = string(form, "password");
  const name = string(form, "name").trim().slice(0, 80);
  const email = string(form, "email").trim();
  const fail = (error: NonNullable<AuthState["error"]>): AuthState => ({ n: prev.n + 1, error, email, name, native });
  if (!name) return fail("name");
  if (!["en", "ru"].includes(native)) return fail("native");
  if (password.length < 10) return fail("short");
  if (!string(form, "consent")) return fail("consent");
  const { data, error } = await db.auth.signUp({
    email,
    password,
    options: {
      data: { native_lang: native, display_name: name },
      emailRedirectTo: site() + "/auth/confirm?type=signup&next=" + encodeURIComponent(next),
    },
  });
  if (error) {
    if (limited(error)) return fail("limited");
    if (error.code === "weak_password") return fail("weak");
    return fail(/signup/i.test(error.message) ? "closed" : "failed");
  }
  // With email confirmation off the new account is already signed in.
  redirect(data.session ? next : here + "&notice=check");
}
export async function joinWorkspace(form: FormData) {
  const db = await database();
  const ticket = string(form, "ticket");
  if (!ticketPattern.test(ticket)) redirect("/workspace");
  const { error } = await db.rpc("redeem_invitation", { ticket });
  redirect(error ? "/join?ticket=" + ticket + "&notice=failed" : "/workspace");
}
export async function recover(form: FormData) {
  const db = await database();
  await db.auth.resetPasswordForEmail(string(form, "email"), {
    redirectTo:
      (process.env.LINGORA_SITE_URL || "http://127.0.0.1:3000") +
      "/auth/confirm?type=recovery",
  });
  redirect("/account/forgot?notice=sent");
}
export async function signOut() {
  const db = await database();
  const { error } = await db.auth.signOut({ scope: "local" });
  if (error) throw Error("Sign out failed");
  redirect("/account");
}
export async function confirm(form: FormData) {
  const db = await database(),
    type = string(form, "type"),
    ticket = string(form, "ticket"),
    hash = string(form, "token_hash");
  if (
    !["invite", "recovery", "signup"].includes(type) ||
    !hash ||
    (type === "invite" && !/^[a-f0-9]{64}$/.test(ticket))
  )
    redirect("/account?notice=invalid");
  if (type === "signup") {
    // Consumed only on submission so email link scanners cannot confirm an address by accident.
    const next = safeNext(string(form, "next"));
    const { error } = await db.auth.verifyOtp({ type: "email", token_hash: hash });
    if (error && !(await db.auth.getUser()).data.user) redirect("/account?notice=invalid");
    redirect(next);
  }
  const password = string(form, "password");
  if (password.length < 10) redirect("/account?notice=invalid");
  // Consume the OTP only on explicit submission. Email link scanners can safely open the page.
  const { error } = await db.auth.verifyOtp({
    type: type as "invite" | "recovery",
    token_hash: hash,
  });
  // An interrupted invitation can resume after email verification using the existing session.
  if (error && !(type === "invite" && (await db.auth.getUser()).data.user))
    redirect("/account?notice=invalid");
  if (ticket) {
    const { error: denied } = await db.rpc("redeem_invitation", { ticket });
    if (denied) {
      await db.auth.signOut({ scope: "local" });
      redirect("/account?notice=invalid");
    }
  }
  const updated = await db.auth.updateUser({ password });
  if (updated.error) redirect("/account?notice=reset");
  const jar = await cookies();
  const fromCookie = parseStoredMode(jar.get(UI_MODE_COOKIE)?.value);
  if (fromCookie) {
    await db.from("profiles").update({ mode: fromCookie }).eq("id", (await db.auth.getUser()).data.user!.id);
  }
  redirect("/workspace");
}
