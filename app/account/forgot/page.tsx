import Link from "next/link";
import { configured } from "../../../lib/db/server";
import { recover } from "../actions";
import { PublicHeader } from "../../public-header";
import { resolveInterfaceMode, titled } from "../../../lib/locale-server";
import { translator } from "../../../lib/demo";
import { BusySubmit } from "../../busy-submit";

export default async function Forgot({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { notice } = await searchParams;
  const t = translator(await resolveInterfaceMode());
  return (
    <>
      <PublicHeader />
      <main className="reader">
        <p className="kicker">Lingora</p>
        <h1>{t("Forgot your password?", "Забыли пароль?")}</h1>
        <p className="intro">
          {t(
            "Enter the email you signed up with. If an account exists, we will send a link to choose a new password.",
            "Введите почту, с которой вы регистрировались. Если аккаунт есть, мы отправим ссылку для нового пароля."
          )}
        </p>
        {notice === "sent" && (
          <p role="status" className="feedback good">
            {t(
              "If that address has an account, a reset link is on its way. Check your inbox.",
              "Если у этого адреса есть аккаунт, ссылка уже отправлена. Проверьте почту."
            )}
          </p>
        )}
        {notice === "sent" && (
          <p>
            <Link href="/account/forgot">{t("Use a different email", "Указать другую почту")}</Link>
          </p>
        )}
        {configured() && notice !== "sent" && (
          <form className="panel settings" action={recover}>
            <label>
              {t("Email", "Электронная почта")}
              <input type="email" name="email" required autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="email" enterKeyHint="send" />
            </label>
            <BusySubmit pending={t("Sending…", "Отправляем…")}>{t("Send reset link", "Отправить ссылку")}</BusySubmit>
          </form>
        )}
        <p>
          <Link href="/account">← {t("Back to sign in", "Назад ко входу")}</Link>
        </p>
      </main>
    </>
  );
}

export const generateMetadata = () => titled("Reset password", "Сброс пароля");
