import Link from "next/link";
import { sessionUser } from "../../lib/db/server";
import { joinWorkspace } from "../account/actions";
import { PublicHeader } from "../public-header";
import { resolveInterfaceMode, titled } from "../../lib/locale-server";
import { translator } from "../../lib/demo";
import { ticketPattern } from "../../lib/next-path";
import { BusySubmit } from "../busy-submit";

export default async function Join({
  searchParams,
}: {
  searchParams: Promise<{ ticket?: string; notice?: string }>;
}) {
  const { ticket = "", notice } = await searchParams;
  const mode = await resolveInterfaceMode();
  const t = translator(mode);
  const valid = ticketPattern.test(ticket);
  const user = (await sessionUser())?.user ?? null;
  const next = encodeURIComponent("/join?ticket=" + ticket);
  return (
    <>
      <PublicHeader />
      <main className="reader">
        <p className="kicker">{t("Lingora · Invitation", "Lingora · Приглашение")}</p>
        <h1>{t("Your partner invited you", "Вас пригласил партнёр")}</h1>
        {!valid ? (
          <p role="alert">{t("This invitation link is not valid.", "Ссылка недействительна.")}</p>
        ) : (
          <>
            <p className="intro">
              {t(
                "Join their Lingora space. Together you choose who teaches and who learns, and you can swap whenever you like.",
                "Присоединяйтесь к их пространству Lingora. Вместе вы выбираете, кто преподаёт, а кто учится, и можете меняться в любой момент."
              )}
            </p>
            {notice === "failed" && (
              <p role="alert" className="feedback try">
                {t(
                  "This invitation could not be used. It is meant for a different email address, or it has expired or already been used.",
                  "Не получилось использовать приглашение. Оно для другого адреса почты, истекло или уже использовано."
                )}
              </p>
            )}
            {user ? (
              <form className="panel" action={joinWorkspace}>
                <input type="hidden" name="ticket" value={ticket} />
                <p>
                  {t("Signed in as", "Вы вошли как")} <b>{user.email}</b>
                </p>
                <BusySubmit pending={t("Joining…", "Присоединяемся…")}>{t("Join workspace", "Присоединиться")}</BusySubmit>
              </form>
            ) : (
              <div className="panel row">
                <Link className="primary" href={"/account/new?next=" + next}>
                  {t("Create account", "Создать аккаунт")}
                </Link>
                <Link className="btn" href={"/account?next=" + next}>
                  {t("I already have an account", "У меня уже есть аккаунт")}
                </Link>
              </div>
            )}
            <p className="hint" style={{ textAlign: "left" }}>
              {t(
                "Use the same email address this invitation was sent to.",
                "Используйте тот же адрес почты, на который отправлено приглашение."
              )}
            </p>
          </>
        )}
      </main>
    </>
  );
}

export const generateMetadata = () => titled("Join your partner", "Присоединиться к партнёру");
