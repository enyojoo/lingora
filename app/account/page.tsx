import Link from "next/link";
import { configured } from "../../lib/db/server";
import { recover, signIn } from "./actions";
import { LanguagePicker } from "../language-picker";
import { resolveInterfaceMode } from "../../lib/locale-server";
import { accountCopy } from "../../lib/public-copy";

export default async function Account({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { notice } = await searchParams;
  const mode = await resolveInterfaceMode();
  const copy = accountCopy(mode);
  const status =
    notice && notice in copy.notices
      ? copy.notices[notice as keyof typeof copy.notices]
      : null;
  return (
    <main className="reader landing">
      <Link className="brand" href="/">
        Lingora
      </Link>
      <h1>{copy.title}</h1>
      <LanguagePicker current={mode} />
      {status && <p role="status">{status}</p>}
      {configured() ? (
        <>
          <form className="panel settings" action={signIn}>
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
            <button className="primary">{copy.submit}</button>
          </form>
          <details className="panel">
            <summary>{copy.forgot}</summary>
            <form className="settings" action={recover}>
              <label>
                {copy.email}
                <input type="email" name="email" required />
              </label>
              <button>{copy.sendLink}</button>
            </form>
          </details>
        </>
      ) : (
        <p>{copy.configure}</p>
      )}
    </main>
  );
}