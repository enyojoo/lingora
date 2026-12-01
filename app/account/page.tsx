import { redirect } from "next/navigation";
import { configured } from "../../lib/db/server";
import { signIn } from "./actions";
import { PublicHeader, signedIn } from "../public-header";
import { resolveInterfaceMode } from "../../lib/locale-server";
import { Bilingual } from "../bilingual-text";
import { accountCopy } from "../../lib/public-copy";
import { safeNext } from "../../lib/next-path";
import { translator } from "../../lib/demo";
import Link from "next/link";
import { BusySubmit } from "../busy-submit";

export default async function Account({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; next?: string }>;
}) {
  const { notice, next: rawNext } = await searchParams;
  const next = safeNext(rawNext);
  if (await signedIn()) redirect(next);
  const mode = await resolveInterfaceMode();
  const copy = accountCopy(mode);
  const status =
    notice && notice in copy.notices
      ? copy.notices[notice as keyof typeof copy.notices]
      : null;
  return (
    <>
      <PublicHeader />
      <main className="reader">
      <h1>
        <Bilingual text={copy.title} mode={mode} block />
      </h1>
      {status && <p role="status">{status}</p>}
      {configured() ? (
        <>
          <form className="panel settings" action={signIn}>
            <input type="hidden" name="next" value={next} />
            <label>
              {copy.email}
              <input
                type="email"
                name="email"
                required
                autoComplete="username"
              />
            </label>
            <label>
              {copy.password}
              <input
                type="password"
                name="password"
                required
                autoComplete="current-password"
              />
            </label>
            <BusySubmit pending={translator(mode)("Signing in…", "Входим…")}>{copy.submit}</BusySubmit>
          </form>
          <p>
            <Link href="/account/forgot">{copy.forgot}</Link>
          </p>
        </>
      ) : (
        <p>{copy.configure}</p>
      )}
      <p>
        {translator(mode)("New here?", "Впервые у нас?")}{" "}
        <Link href={"/account/new?next=" + encodeURIComponent(next)}>
          {translator(mode)("Create an account", "Создать аккаунт")}
        </Link>
      </p>
    </main>
    </>
  );
}