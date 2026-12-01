import Link from "next/link";
import { getWorkspace, signedPhotos } from "../../../lib/workspace";
import { Avatar } from "../avatar";
import { translator, type Mode, toMode } from "../../../lib/demo";
import { Icon } from "../../icons";
import { PartnerInvite, RemovePartner, RoleChooser } from "../pairing";
import { removalSummary } from "../actions";
import { dayIn } from "../../../lib/today";
import { inDaysLabel, monthDay, upcoming, yearsText, type Facts } from "../../../lib/couple";
import { onThisDay } from "../../../lib/memories";
import { StoryCard } from "./story";
import { Milestones, type MemoryChoice, type Milestone } from "./milestones";

import { titled } from "../../../lib/locale-server";
function ago(iso: string, mode: Mode) {
  const minutes = Math.max(1, Math.round((Date.now() - Date.parse(iso)) / 60000));
  const rtf = new Intl.RelativeTimeFormat(mode === "en" ? "en" : "ru", { numeric: "auto" });
  if (minutes < 60) return rtf.format(-minutes, "minute");
  if (minutes < 1440) return rtf.format(-Math.round(minutes / 60), "hour");
  return rtf.format(-Math.round(minutes / 1440), "day");
}

type Db = Awaited<ReturnType<typeof getWorkspace>>["db"];
async function loadCouple(db: Db, me: string, space: string, journey: string | null, today: string) {
  const [story, mile, theirs, mine] = await Promise.all([
    db.from("couple_story").select("started_on,stage,how_met").eq("space_id", space).maybeSingle(),
    db.from("couple_milestones").select("id,kind,title,happened_on,memory_id").eq("space_id", space).order("happened_on"),
    db.rpc("partner_birthday"),
    db.from("profiles").select("birth_month,birth_day,birth_year").eq("id", me).maybeSingle(),
  ]);
  // Not applied yet (or unreachable): leave the new sections out.
  if (story.error || mile.error) return null;
  // The pair's memories this person can see (their own, and the ones shared with them).
  const mem = journey
    ? await db.from("memories").select("id,title,happened_on").eq("journey_id", journey).order("happened_on", { ascending: false }).limit(60)
    : { data: [] as MemoryChoice[] };
  const memories = ((mem.data ?? []) as MemoryChoice[]).filter((m) => typeof m.id === "string");
  const birth = (v: { month?: number; day?: number; year?: number | null } | null) =>
    v && v.month && v.day ? { month: v.month, day: v.day, year: v.year ?? null } : null;
  const own = mine.data?.birth_month && mine.data?.birth_day
    ? { month: mine.data.birth_month as number, day: mine.data.birth_day as number, year: (mine.data.birth_year as number | null) ?? null }
    : null;
  const milestones = (mile.data ?? []) as Milestone[];
  return {
    story: { started_on: story.data?.started_on ?? null, stage: story.data?.stage ?? "", how_met: story.data?.how_met ?? "" },
    milestones,
    memories,
    partnerBirthday: birth(theirs.error ? null : (theirs.data as { month?: number; day?: number; year?: number | null } | null)),
    facts: {
      started_on: story.data?.started_on ?? null,
      milestones,
      me: own,
      partner: birth(theirs.error ? null : (theirs.data as { month?: number; day?: number; year?: number | null } | null)),
    } satisfies Facts,
    today: onThisDay(memories, today)[0] ?? null,
    latest: memories[0] ?? null,
  };
}

/** Birthdays, the anniversary and yearly echoes of milestones over the next two months. */
function ComingUp({ mode, facts, today, partnerName }: { mode: Mode; facts: Facts; today: string; partnerName: string }) {
  const t = translator(mode);
  const ru = mode === "ru";
  const list = upcoming(facts, today, 60, ru);
  if (!list.length) return null;
  const text = (o: (typeof list)[number]) => {
    if (o.kind === "birthday")
      return o.whose === "me"
        ? [t("Your birthday", "Ваш день рождения"), o.years ? t(`Turning ${o.years}`, `Исполняется ${o.years}`) : ""]
        : [ru ? `День рождения: ${partnerName}` : `${partnerName}'s birthday`, o.years ? t(`Turning ${o.years}`, `Исполняется ${o.years}`) : ""];
    if (o.kind === "anniversary")
      return [t("Your anniversary", "Ваша годовщина"), o.years ? t(`${yearsText(o.years, false)} together`, `${yearsText(o.years, true)} вместе`) : ""];
    return [ru ? `Годовщина: ${o.label}` : `Anniversary: ${o.label}`, o.years ? yearsText(o.years, ru) : ""];
  };
  return (
    <section className="panel" aria-labelledby="soon-title">
      <h2 id="soon-title">{t("Coming up", "Скоро")}</h2>
      <ul className="soon-list">
        {list.map((o, i) => {
          const [title, detail] = text(o);
          return (
            <li key={i}>
              <Icon name={o.kind === "birthday" ? "gift" : o.kind === "anniversary" ? "together" : "calendar"} size={20} />
              <span>
                <strong>{title}</strong>
                <small>{[monthDay(Number(o.on.slice(5, 7)), Number(o.on.slice(8, 10)), ru), detail].filter(Boolean).join(" · ")}</small>
              </span>
              <span className={"chip" + (o.inDays <= 7 ? " gold" : "")}>{inDaysLabel(o.inDays, ru)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default async function PartnerPage() {
  const { db, user, state } = await getWorkspace();
  const { data } = await db.from("profiles").select("mode,review_timezone").eq("id", user.id).single();
  const mode = toMode(data?.mode);
  const t = translator(mode);
  const partner = state?.partner ?? null;
  // Older databases do not have the removal functions yet; hide the section instead of failing.
  const removal = partner && state?.owner ? await removalSummary().catch(() => null) : null;
  const name = partner?.name || partner?.email || t("Your partner", "Ваш партнёр");
  const photos = await signedPhotos(db, [partner?.avatar]);
  const partnerPhoto = partner?.avatar ? (photos.get(partner.avatar) ?? null) : null;
  const today = dayIn(data?.review_timezone || "UTC");
  const ru = mode === "ru";
  // Everything below reads tables from migration 026: a database without it simply shows the page as before.
  const couple = partner && state ? await loadCouple(db, user.id, state.space, state.journey, today) : null;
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
                {couple?.partnerBirthday && (
                  <div>
                    <dt>{t("Birthday", "День рождения")}</dt>
                    <dd>{monthDay(couple.partnerBirthday.month, couple.partnerBirthday.day, ru)}</dd>
                  </div>
                )}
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
          {couple && (
            <>
              <StoryCard mode={mode} story={couple.story} today={today} />
              {!couple.facts.me && (
                <p className="prompt">
                  {t("Add your birthday in your profile so your partner can be reminded.", "Добавьте день рождения в профиле, чтобы партнёр получил напоминание.")}{" "}
                  <Link href="/workspace/profile">{t("Open profile", "Открыть профиль")}</Link>
                </p>
              )}
              <ComingUp mode={mode} facts={couple.facts} today={today} partnerName={name} />
              <Milestones mode={mode} items={couple.milestones} memories={couple.memories} journey={state?.journey ?? null} today={today} startedOn={couple.story.started_on} />
              {state?.journey && (
                <section className="panel">
                  <h2>{t("Memories", "Воспоминания")}</h2>
                  {couple.today && (
                    <p>
                      <Icon name="calendar" size={16} />{" "}
                      {t("On this day", "В этот день")}
                      {" · "}
                      {couple.today.yearsAgo === 1 ? t("1 year ago", "1 год назад") : t(`${couple.today.yearsAgo} years ago`, `${yearsText(couple.today.yearsAgo, true)} назад`)}
                      {": "}
                      <Link href={`/workspace/${state.journey}/memories#memory-${couple.today.entry.id}`}>{couple.today.entry.title}</Link>
                    </p>
                  )}
                  {couple.latest && (
                    <p>
                      {t("Latest", "Последнее")}
                      {": "}
                      <Link href={`/workspace/${state.journey}/memories#memory-${couple.latest.id}`}>{couple.latest.title}</Link>
                    </p>
                  )}
                  <p className="row">
                    <Link className="btn primary" href={`/workspace/${state.journey}/memories?new=1`}>
                      <Icon name="camera" size={18} /> {t("Share a memory", "Поделиться воспоминанием")}
                    </Link>
                    <Link className="btn" href={`/workspace/${state.journey}/memories`}>
                      <Icon name="image" size={18} /> {t("Open memories", "Открыть воспоминания")}
                    </Link>
                  </p>
                </section>
              )}
            </>
          )}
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

export const generateMetadata = () => titled("Partner", "Партнёр");
