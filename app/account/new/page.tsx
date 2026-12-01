import { redirect } from "next/navigation";
import Link from "next/link";
import { configured } from "../../../lib/db/server";
import { signUp } from "../actions";
import { PublicHeader, signedIn } from "../../public-header";
import { resolveInterfaceMode } from "../../../lib/locale-server";
import { translator } from "../../../lib/demo";
import { safeNext } from "../../../lib/next-path";
import { BusySubmit } from "../../busy-submit";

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
          <form className="panel settings" action={signUp}>
            <input type="hidden" name="next" value={next} />
            <label>
              {t("Your name", "Ваше имя")}
              <input name="name" required maxLength={80} autoComplete="given-name" placeholder={t("What your partner will call you", "Так вас будет видеть партнёр")} />
            </label>
            <label>
              {t("Email", "Электронная почта")}
              <input type="email" name="email" required autoComplete="username" />
            </label>
            <label>
              {t("Password (10+ characters)", "Пароль (не менее 10 символов)")}
              <input type="password" name="password" required minLength={10} autoComplete="new-password" />
            </label>
            <fieldset className="lang-choice">
              <legend>{t("Which language do you speak first?", "На каком языке вы говорите с детства?")}</legend>
              {(
                [
                  ["en", "English", t("I speak English and can teach it.", "Я говорю по-английски и могу этому учить.")],
                  ["ru", "Русский", t("I speak Russian and can teach it.", "Я говорю по-русски и могу этому учить.")],
                ] as const
              ).map(([value, name, hint]) => (
                <label key={value} className="lang-card">
                  <input type="radio" name="native" value={value} required defaultChecked={(mode === "ru") === (value === "ru")} />
                  <strong>{name}</strong>
                  <span>{hint}</span>
                </label>
              ))}
            </fieldset>
            <p className="hint" style={{ textAlign: "left" }}>
              {t(
                "Lingora teaches English and Russian to each other, so your partner should speak the other one. You choose together who teaches and who learns, and you can swap any time.",
                "Lingora учит английскому и русскому друг друга, поэтому ваш партнёр должен говорить на другом языке. Вы вместе выбираете, кто преподаёт, а кто учится, и можете меняться."
              )}
            </p>
            <label className="check">
              <input type="checkbox" name="consent" value="yes" required />
              {t(
                "I understand my notes and recordings stay private unless I share them.",
                "Я понимаю: заметки и записи остаются личными, пока я ими не поделюсь."
              )}
            </label>
            <BusySubmit pending={t("Creating your space…", "Создаём пространство…")}>{t("Create account", "Создать аккаунт")}</BusySubmit>
          </form>
        ) : null}
        <p>
          {t("Already have an account?", "Уже есть аккаунт?")}{" "}
          <Link href={"/account?next=" + encodeURIComponent(next)}>{t("Sign in", "Войти")}</Link>
        </p>
      </main>
    </>
  );
}
