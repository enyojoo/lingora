import Link from "next/link";
import { getWorkspace, signedPhotos } from "../../../lib/workspace";
import { Avatar } from "../avatar";
import { translator, type Mode, toMode } from "../../../lib/demo";
import { Icon } from "../../icons";
import { PartnerInvite, RemovePartner, RoleChooser } from "../pairing";
import { removalSummary } from "../actions";

function ago(iso: string, mode: Mode) {
  const minutes = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000));
  const rtf = new Intl.RelativeTimeFormat(mode === "en" ? "en" : "ru", { numeric: "auto" });
  if (minutes < 60) return rtf.format(-minutes, "minute");
  if (minutes < 1440) return rtf.format(-Math.round(minutes / 60), "hour");
  return rtf.format(-Math.round(minutes / 1440), "day");
}

export default async function PartnerPage() {
  const { db, user, state } = await getWorkspace();
  const { data } = await db.from("profiles").select("mode").eq("id", user.id).single();
  const mode = toMode(data?.mode);
  const t = translator(mode);
  const partner = state?.partner ?? null;
  // Older databases do not have the removal functions yet; hide the section instead of failing.
  const removal = partner && state?.owner ? await removalSummary().catch(() => null) : null;
  const name = partner?.name || partner?.email || t("Your partner", "Ваш партнёр");
  const photos = await signedPhotos(db, [partner?.avatar]);
  const partnerPhoto = partner?.avatar ? (photos.get(partner.avatar) ?? null) : null;
  const since = partner?.joined
    ? new Date(partner.joined).toLocaleDateString(mode === "en" ? "en-GB" : "ru-RU", { dateStyle: "long" })
    : null;
  return (
    <main className="reader">
      <Link className="back" href="/workspace">
        <Icon name="back" size={18} /> {t("Home", "Главная")}
      </Link>
      <p className="kicker">{t("Partner", "Партнёр")}</p>
      <h1>{partner ? t("Your partner", "Ваш партнёр") : t("Invite your partner", "Пригласите партнёра")}</h1>

      {!partner ? (
        <>
          <p className="row">
            <span className={"chip " + (state?.pending ? "gold" : "")}>
              {state?.pending
                ? t("Invited", "Приглашён(а)") + " · " + t("waiting for", "ждём") + " " + state.pending.email
                : t("No partner yet", "Партнёра пока нет")}
            </span>
          </p>
          <p className="intro">
            {t(
              "Lingora is made for two. Here is how pairing works.",
              "Lingora создана для двоих. Вот как работает пара."
            )}
          </p>
          <ol className="steps-list">
            <li>{t("Enter your partner's email and create a private link.", "Введите почту партнёра и создайте личную ссылку.")}</li>
            <li>{t("Send the link to them yourself. It works only for that email and only once.", "Отправьте ссылку сами. Она работает только для этой почты и только один раз.")}</li>
            <li>{t("They sign up or sign in with that email and tap Join.", "Партнёр регистрируется или входит с этой почтой и нажимает «Присоединиться».")}</li>
            <li>{t("You choose together who teaches and who learns. Swap any time.", "Вы вместе выбираете, кто преподаёт, а кто учится. Меняйтесь в любой момент.")}</li>
          </ol>
          {state?.native ? (
            <PartnerInvite mode={mode} pending={state.pending} />
          ) : (
            <p className="prompt">
              {t("Choose your first language on the home page first.", "Сначала выберите родной язык на главной странице.")}
            </p>
          )}
        </>
      ) : (
        <>
          <section className="panel partner-profile">
            <div className="partner-photo">
              <Avatar src={partnerPhoto} initial={name.charAt(0).toUpperCase()} size={160} className="big" />
              {/* Green when online, always grey when not. */}
              <span
                className={"online-dot" + (partner.online ? "" : " off")}
                role="img"
                aria-label={partner.online ? t("Online now", "Сейчас в сети") : t("Offline", "Не в сети")}
              />
            </div>
            <div className="partner-body">
              <h2>{name}</h2>
              {partner.email && partner.email !== name && <p className="partner-email">{partner.email}</p>}
              <dl className="partner-facts">
                <div>
                  <dt>{t("Status", "Статус")}</dt>
                  <dd>
                    {partner.online
                      ? t("Online now", "Сейчас в сети")
                      : partner.lastSeen || partner.lastSignIn
                        ? (partner.lastSeen ? t("Last seen", "Был(а) в сети") : t("Last signed in", "Последний вход")) +
                          " " +
                          ago((partner.lastSeen || partner.lastSignIn) as string, mode)
                        : t("Offline", "Не в сети")}
                  </dd>
                </div>
                <div>
                  <dt>{t("First language", "Родной язык")}</dt>
                  <dd>{partner.native === "ru" ? "Русский" : partner.native === "en" ? "English" : t("not set", "не указан")}</dd>
                </div>
                <div>
                  <dt>{t("Paired", "В паре")}</dt>
                  <dd>{since || t("Paired", "В паре")}</dd>
                </div>
              </dl>
              {state?.role && (
                <p className="partner-role">
                  <Icon name={state.role === "teach" ? "book" : "teach"} size={20} />
                  {state.role === "teach" ? t("You teach, they learn", "Вы преподаёте, партнёр учится") : t("They teach, you learn", "Партнёр преподаёт, вы учитесь")}
                </p>
              )}
            </div>
          </section>
          {state && state.journeys.length > 0 ? (
            <RoleChooser mode={mode} partnerName={partner.name} current={state.role} />
          ) : (
            <p className="prompt">
              {t(
                "Lingora teaches English and Russian to each other, so a pair needs one speaker of each.",
                "Lingora учит английскому и русскому друг друга, поэтому в паре нужен говорящий на каждом из языков."
              )}
            </p>
          )}
          <section className="panel">
            <h2>{t("How roles work", "Как работают роли")}</h2>
            <ul className="steps-list">
              <li>{t("One teaches, one learns. Choosing a role gives your partner the other one.", "Один преподаёт, другой учится. Выбрав роль, вы даёте партнёру противоположную.")}</li>
              <li>{t("Each direction keeps its own progress, so swapping never loses anything.", "У каждого направления свой прогресс, поэтому при смене ролей ничего не теряется.")}</li>
              <li>{t("Private notes and recordings stay private to their author.", "Личные заметки и записи остаются личными у автора.")}</li>
            </ul>
          </section>
          {removal?.partner && <RemovePartner mode={mode} summary={removal} />}
        </>
      )}
    </main>
  );
}
