import { redirect } from "next/navigation";
import Link from "next/link";
import { configured } from "../../../lib/db/server";
import { SignUpForm } from "../forms";
import { PublicHeader, signedIn } from "../../public-header";
import { resolveInterfaceMode, titled } from "../../../lib/locale-server";
import { translator } from "../../../lib/demo";
import { safeNext } from "../../../lib/next-path";

export default async function NewAccount({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; next?: string }>;
}) {
  const { notice, next: rawNext } = await searchParams;
  const next = safeNext(rawNext);
  if (await signedIn()) redirect(next);
  const mode = await resolveInterfaceMode();
  const t = translator(mode);
  const notices: Record<string, string> = {
    check: t(
      "Check your email and open the confirmation link to finish creating your account.",
      "Проверьте почту и откройте ссылку, чтобы завершить создание аккаунта."
    ),
    invalid: t(
      "Please fill in every field. The password needs at least 10 characters.",
      "Заполните все поля. Пароль - не менее 10 символов."
    ),
    closed: t(
      "New accounts are not open on this server yet.",
      "Регистрация на этом сервере пока закрыта."
    ),
    failed: t("Could not create the account. Try again.", "Не удалось создать аккаунт. Попробуйте ещё раз."),
  };
  return (
    <>
      <PublicHeader />
      <main className="reader">
        <p className="kicker">{t("Lingora", "Lingora")}</p>
        <h1>{t("Create your space", "Создайте своё пространство")}</h1>
        <p className="intro">
          {t(
            "Learn a language and discover each other. Make an account, invite your partner, and choose together who teaches.",
            "Учите язык и узнавайте друг друга. Создайте аккаунт, пригласите партнёра и вместе решите, кто преподаёт."
          )}
        </p>
        {notice && notices[notice] && <p role="status" className="feedback good">{notices[notice]}</p>}
        {configured() && notice !== "check" ? (
          <SignUpForm mode={mode} next={next} />
        ) : null}
        <p>
          {t("Already have an account?", "Уже есть аккаунт?")}{" "}
          <Link href={"/account?next=" + encodeURIComponent(next)}>{t("Sign in", "Войти")}</Link>
        </p>
      </main>
    </>
  );
}

export const generateMetadata = () => titled("Create account", "Регистрация");
