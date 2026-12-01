import Link from "next/link";
import { Icon } from "../icons";
import { translator, type Mode } from "../../lib/demo";
import { agoLabel, attention, weekDots, type LearnerActivity } from "../../lib/teacher-view";

/**
 * The teacher's view of how their learner is getting on: when they last studied, the last seven days,
 * words that need practice, and what needs the teacher's attention. Shows counts and dates only.
 */
export function TeacherPulse({
  mode,
  journey,
  name,
  online,
  activity,
  homework,
  zone,
  now,
}: {
  mode: Mode;
  journey: string;
  name: string;
  online: boolean;
  /** Null when the database summary is not available (migration not applied). */
  activity: LearnerActivity | null;
  homework: { toReview: number; overdue: number };
  zone: string;
  now: Date;
}) {
  const t = translator(mode);
  const ru = mode === "ru";
  const sharing = activity?.shared === true;
  const items = attention({ toReview: homework.toReview, overdue: homework.overdue, lastActive: activity?.lastActive ?? null, shared: sharing, now });
  const dots = sharing ? weekDots(activity!.recent, zone, now) : [];
  const weekday = new Intl.DateTimeFormat(ru ? "ru-RU" : "en-GB", { weekday: "narrow", timeZone: "UTC" });
  const studied = dots.filter((d) => d.active).length;
  if (!sharing && items.length === 0 && !activity?.joined) return null;
  return (
    <section className="pulse" aria-labelledby="pulse-title">
      <div className="pulse-head">
        <h2 id="pulse-title">{t("How " + name + " is doing", "Как занимается " + name)}</h2>
        {sharing && (
          <span className="pulse-last">
            <i className={"online-dot inline" + (online ? "" : " off")} />{" "}
            {online
              ? t("Online now", "Сейчас в сети")
              : activity!.lastActive
                ? t("Last studied ", "Занимался(ась) ") + agoLabel(activity!.lastActive, now, ru)
                : t("No study yet", "Занятий пока нет")}
          </span>
        )}
      </div>

      {sharing ? (
        <>
          <div className="pulse-week" aria-label={t(`Studied on ${studied} of the last 7 days`, `Занимались в ${studied} из последних 7 дней`)}>
            {dots.map((d) => (
              <span key={d.day} className={"pulse-day" + (d.active ? " on" : "")}>
                <i aria-hidden="true" />
                <small>{weekday.format(new Date(d.day + "T00:00:00Z"))}</small>
              </span>
            ))}
            <span className="pulse-days">{t(`${studied} of 7 days`, `${studied} из 7 дней`)}</span>
          </div>
          <dl className="partner-facts">
            <div>
              <dt>{t("Lessons this week", "Уроков за неделю")}</dt>
              <dd>{activity!.lessonsWeek}</dd>
            </div>
            <div>
              <dt>{t("Words saved", "Сохранено слов")}</dt>
              <dd>{activity!.wordsTotal}</dd>
            </div>
            <div>
              <dt>{t("Words due", "К повтору")}</dt>
              <dd>{activity!.wordsDue}</dd>
            </div>
          </dl>
          {activity!.weak.length > 0 && (
            <div className="pulse-weak">
              <h3>{t("Words to practise together", "Слова, которые стоит повторить вместе")}</h3>
              <ul>
                {activity!.weak.map((w) => (
                  <li key={w.lesson + w.term}>
                    <Link href={"/workspace/" + journey + "/" + w.lesson + "?activity=words"}>{w.term}</Link>
                    <small>
                      {w.mistake ? t("missed in games", "ошибка в играх") : ""}
                      {w.mistake && w.lapses > 0 ? " · " : ""}
                      {w.lapses > 0 ? t(`forgotten ${w.lapses}×`, `забыто: ${w.lapses}`) : ""}
                    </small>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : activity?.joined ? (
        <p className="hint" style={{ textAlign: "left" }}>
          {t(name + " has chosen not to share study activity. Lesson progress below is still shared.", name + " решил(а) не показывать учёбу. Прогресс по урокам ниже по-прежнему виден.")}
        </p>
      ) : null}

      {items.length > 0 && (
        <ul className="pulse-attention">
          {items.map((a) =>
            a.kind === "quiet" ? (
              <li key="quiet">
                <Icon name="hourglass" size={18} /> {t(`No study for ${a.days} days. A kind nudge may help.`, `Занятий нет уже ${a.days} дн. Возможно, поможет тёплое напоминание.`)}
              </li>
            ) : (
              <li key={a.kind}>
                <Icon name={a.kind === "answers" ? "send" : "clock"} size={18} />{" "}
                <Link href={"/workspace/" + journey + "/homework"}>
                  {a.kind === "answers"
                    ? t(`${a.count} ${a.count === 1 ? "answer" : "answers"} to review`, `Ответов для проверки: ${a.count}`)
                    : t(`${a.count} ${a.count === 1 ? "task is" : "tasks are"} late`, `Просроченных заданий: ${a.count}`)}
                </Link>
              </li>
            )
          )}
        </ul>
      )}
    </section>
  );
}
