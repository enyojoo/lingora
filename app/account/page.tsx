import { redirect } from "next/navigation";
import { configured } from "../../lib/db/server";
import { SignInForm } from "./forms";
import { PublicHeader, signedIn } from "../public-header";
import { resolveInterfaceMode, titled } from "../../lib/locale-server";
import { Bilingual } from "../bilingual-text";
import { accountCopy } from "../../lib/public-copy";
import { safeNext } from "../../lib/next-path";
import { translator } from "../../lib/demo";
import Link from "next/link";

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
          <SignInForm mode={mode} next={next} />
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

export const generateMetadata = () => titled("Sign in", "Вход");
