import { confirm } from "../../account/actions";
import { PublicHeader } from "../../public-header";
import { resolveInterfaceMode } from "../../../lib/locale-server";
import { confirmCopy } from "../../../lib/public-copy";
import { translator } from "../../../lib/demo";
import { PasswordField } from "../../password-field";
import { BusySubmit } from "../../busy-submit";

export default async function Confirm({
  searchParams,
}: {
  searchParams: Promise<{
    type?: string;
    ticket?: string;
    token_hash?: string;
    next?: string;
  }>;
}) {
  const params = await searchParams;
  const mode = await resolveInterfaceMode();
  const t = translator(mode);
  const signup = params.type === "signup";
  const kind = params.type === "invite" ? "invite" : "recovery";
  const copy = confirmCopy(mode, kind);
  return (
    <>
      <PublicHeader />
      <main className="reader">
      <p className="kicker">
        {t("Lingora · Private space", "Lingora · Личное пространство")}
      </p>
      <h1>
        {signup ? t("Confirm your email.", "Подтвердите почту.") : copy.title}
        {!signup && (
          <>
            <br />
            <em>{copy.titleEm}</em>
          </>
        )}
      </h1>
      <form className="panel settings" action={confirm}>
        {(["type", "ticket", "token_hash", "next"] as const).map((key) => (
          <input key={key} type="hidden" name={key} value={params[key] || ""} />
        ))}
        {signup ? (
          <>
            <p>{t("Confirm your email address to finish creating your account.", "Подтвердите адрес почты, чтобы завершить создание аккаунта.")}</p>
            <BusySubmit pending={t("Confirming…", "Подтверждаем…")}>{t("Confirm email", "Подтвердить почту")}</BusySubmit>
          </>
        ) : (
        <>
        <PasswordField label={copy.password} mode={mode} autoComplete="new-password" newPassword />
        <p>{copy.hint}</p>
        <BusySubmit pending={t("Saving…", "Сохраняем…")}>{copy.submit}</BusySubmit>
        </>
        )}
      </form>
    </main>
    </>
  );
}