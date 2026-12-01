import Link from "next/link";
import { getWorkspace, signedPhotos } from "../../../lib/workspace";
import { Avatar } from "../avatar";
import { DailyArt } from "../../art";
import { toMode, translator } from "../../../lib/demo";
import { Icon } from "../../icons";
import { type LoveKey, type TraitKey } from "../../../lib/insights";
import { DeleteResults, Ideas, ShareToggle } from "./ideas";
import { buildIdeas, type SharedInsights } from "../../../lib/care-view";
import { LoveSummary, TraitSummary } from "./views";

import { titled } from "../../../lib/locale-server";
export default async function InsightsPage() {
  const { db, user, state } = await getWorkspace();
  const [profile, mine, feedback] = await Promise.all([
    db.from("profiles").select("mode").eq("id", user.id).single(),
    db.from("insights").select("*").eq("user_id", user.id).maybeSingle(),
    db.from("care_feedback").select("idea_id,status"),
  ]);
  const mode = toMode(profile.data?.mode);
  const t = translator(mode);
  const back = (
    <Link className="back" href="/workspace">
      <Icon name="back" size={18} /> {t("Home", "Главная")}
    </Link>
  );

  // The tables arrive with a database update; until then explain instead of failing.
  if (mine.error) {
    return (
      <main className="reader">
        {back}
        <h1>{t("Know each other", "Узнаём друг друга")}</h1>
        <p className="prompt">
          {t(
            "This feature needs a database update. Apply supabase/migrations/202612010019_insights.sql, then reload.",
            "Для этой функции нужно обновить базу данных. Примените supabase/migrations/202612010019_insights.sql и перезагрузите страницу."
          )}
        </p>
      </main>
    );
  }

  const partner = state?.partner ?? null;
  const partnerName = partner?.name || partner?.email || t("Your partner", "Ваш партнёр");
  const shared = partner ? ((await db.rpc("partner_insights")).data as SharedInsights) : null;
  const my = mine.data;
  const myLove = (my?.love_receive as LoveKey[] | null) ?? null;
  const myGive = (my?.love_give as LoveKey[] | null) ?? null;
  const myScores = (my?.personality as Record<TraitKey, number> | null) ?? null;

  const rows = feedback.data ?? [];
  const items = partner
    ? buildIdeas({ mode, userId: user.id, shared, feedback: rows, partnerNative: partner.native, myNative: state?.native })
    : [];
  const photos = await signedPhotos(db, [partner?.avatar]);
  const partnerPhoto = partner?.avatar ? (photos.get(partner.avatar) ?? null) : null;
  const when = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleDateString(mode === "ru" ? "ru-RU" : "en-GB", { dateStyle: "medium" }) : "";
  const steps: [string, boolean][] = [
    [t("Your love languages", "Ваши языки любви"), Boolean(myLove)],
    [t("Your personality", "Ваша личность"), Boolean(myScores)],
    [t("Choose what to share", "Решите, чем поделиться"), Boolean(my?.share_love || my?.share_personality)],
    [t("See " + (partner?.name || "your partner"), "Увидеть " + (partner?.name || "партнёра")), Boolean(shared?.love || shared?.personality)],
  ];

  return (
    <main className="reader wide stack">
      {back}
      <section className="insights-hero">
        <div>
          <p className="kicker"><Icon name="heart" size={14} /> {t("Together", "Вместе")}</p>
          <h1>{t("Know each other", "Узнаём друг друга")}</h1>
          <p>
            {t(
              "Two short, optional tools to understand how you each give and receive love. They start conversations, never score your relationship, and nothing is shared unless you choose.",
              "Два коротких необязательных инструмента, чтобы понять, как каждый из вас проявляет и принимает любовь. Они помогают разговору, никогда не оценивают ваши отношения, и ничем не делятся без вашего выбора."
            )}
          </p>
        </div>
        <DailyArt />
        <ol className="steps-bar" aria-label={t("Your progress", "Ваш прогресс")}>
          {steps.map(([label, done], i) => (
            <li key={label} className={done ? "done" : ""}>
              <span className="dot">{done ? <Icon name="check" size={14} /> : i + 1}</span>
              {label}
            </li>
          ))}
        </ol>
      </section>

      <div className="block">
      <div className="section-lead">
        <h2>{t("About you", "О вас")}</h2>
        <small>{t("Private until you share", "Видно только вам, пока не поделитесь")}</small>
      </div>
      <div className="insight-grid">
        <section className="insight-card">
          <div className="card-head">
            <span className="badge-ico rose"><Icon name="heart" size={22} /></span>
            <h3>{t("Love languages", "Языки любви")}</h3>
            {myLove && <span className="chip"><Icon name="check" size={14} /> {when(my?.love_updated_at)}</span>}
          </div>
          {myLove ? (
            <>
              <LoveSummary mode={mode} order={myLove} note={my?.love_note || undefined} give={myGive} />
              <Link className="btn" href="/workspace/insights/love"><Icon name="edit" size={18} /> {t("Edit or retake", "Изменить или пройти снова")}</Link>
            </>
          ) : (
            <>
              <p>{t("How you feel most cared for: words, time, gifts, help or closeness. Take a 3 minute quiz.", "Как вы лучше всего чувствуете заботу: слова, время, подарки, помощь или близость. Опрос на 3 минуты.")}</p>
              <Link className="primary" href="/workspace/insights/love">{t("Start", "Начать")} →</Link>
            </>
          )}
          <ShareToggle mode={mode} partner={partnerName} kind="love" love={Boolean(my?.share_love)} personality={Boolean(my?.share_personality)} ready={Boolean(myLove)} />
        </section>

        <section className="insight-card">
          <div className="card-head">
            <span className="badge-ico plum"><Icon name="sparkles" size={22} /></span>
            <h3>{t("Personality", "Личность")}</h3>
            {myScores && <span className="chip"><Icon name="check" size={14} /> {when(my?.personality_updated_at)}</span>}
          </div>
          {myScores ? (
            <>
              <TraitSummary mode={mode} scores={myScores} />
              <Link className="btn" href="/workspace/insights/personality"><Icon name="edit" size={18} /> {t("Retake", "Пройти снова")}</Link>
            </>
          ) : (
            <>
              <p>{t("How you think, feel and act: curiosity, order, energy, warmth, calm. 20 quick statements.", "Как вы думаете и чувствуете: любопытство, порядок, энергия, теплота, покой. 20 коротких утверждений.")}</p>
              <Link className="primary" href="/workspace/insights/personality">{t("Start", "Начать")} →</Link>
            </>
          )}
          <ShareToggle mode={mode} partner={partnerName} kind="personality" love={Boolean(my?.share_love)} personality={Boolean(my?.share_personality)} ready={Boolean(myScores)} />
        </section>
      </div>
      </div>

      {!partner ? (
        <section className="insight-card empty-card">
          <h3>{t("Your partner", "Ваш партнёр")}</h3>
          <p>{t("Once your partner joins you will see what they choose to share, and get ideas for showing care.", "Когда партнёр присоединится, вы увидите то, чем он решит поделиться, и получите идеи, как проявить заботу.")}</p>
          <Link className="btn" href="/workspace/partner">{t("Invite your partner", "Пригласить партнёра")}</Link>
        </section>
      ) : (
        <>
          <div className="block">
          <div className="section-lead">
            <span className="partner-head">
              <Avatar src={partnerPhoto} initial={partnerName.charAt(0).toUpperCase()} size={44} />
              <h2>{partnerName}</h2>
            </span>
            <small>{t("Only what they chose to share", "Только то, чем они решили поделиться")}</small>
          </div>
          <div className="insight-grid">
            {shared?.love ? (
              <section className="insight-card">
                <div className="card-head">
                  <span className="badge-ico rose"><Icon name="heart" size={22} /></span>
                  <h3>{t("Love languages", "Языки любви")}</h3>
                </div>
                <LoveSummary mode={mode} order={shared.love.receive} note={shared.love.note || undefined} give={shared.love.give} />
              </section>
            ) : (
              <section className="insight-card empty-card">
                <h3>{t("Love languages", "Языки любви")}</h3>
                <p>{t("Not shared yet. If you are curious, you can ask kindly. It is their choice.", "Пока не открыто. Если интересно, можно мягко спросить. Это их выбор.")}</p>
              </section>
            )}
            {shared?.personality ? (
              <section className="insight-card">
                <div className="card-head">
                  <span className="badge-ico plum"><Icon name="sparkles" size={22} /></span>
                  <h3>{t("Personality", "Личность")}</h3>
                </div>
                <TraitSummary mode={mode} scores={shared.personality.scores} />
              </section>
            ) : (
              <section className="insight-card empty-card">
                <h3>{t("Personality", "Личность")}</h3>
                <p>{t("Not shared yet.", "Пока не открыто.")}</p>
              </section>
            )}
          </div>
          </div>

          <div className="block">
          <div className="section-lead">
            <h2>{t("This week for", "На этой неделе для")} {partnerName}</h2>
            <small>{t("Skip anything that does not fit", "Пропускайте всё, что не подходит")}</small>
          </div>
          <p className="intro" style={{ margin: 0 }}>
            {t(
              "Small, kind things matched to what they shared. Nothing here is a test, and nobody is keeping score.",
              "Небольшие добрые дела по тому, чем они поделились. Это не проверка, и никто не ведёт счёт."
            )}
          </p>
          <Ideas mode={mode} items={items} />
          </div>
        </>
      )}

      <DeleteResults mode={mode} />
      <p className="hint" style={{ textAlign: "left" }}>
        {t(
          "These tools are for reflection and conversation. They are not therapy, and differences between you are not problems.",
          "Эти инструменты нужны для размышлений и разговоров. Это не терапия, а различия между вами не проблемы."
        )}
      </p>
    </main>
  );
}

export const generateMetadata = () => titled("Know each other", "Узнаём друг друга");
