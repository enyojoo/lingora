import { Icon } from "../../icons";
import { loveGuide, loveKeys, loveMeta } from "../../../lib/insights";
import type { Mode } from "../../../lib/demo";

/** What each love language means, with everyday examples. */
export function LoveGuide({ mode, open = false }: { mode: Mode; open?: boolean }) {
  const t = (en: string, ru: string) => (mode === "ru" ? ru : en);
  const pick = (p: readonly [string, string]) => (mode === "ru" ? p[1] : p[0]);
  return (
    <details className="panel guide" open={open}>
      <summary>
        <Icon name="book" size={20} /> {t("What are the five love languages?", "Что такое пять языков любви?")}
      </summary>
      <p>
        {t(
          "People tend to feel most cared for in different ways. These five are a popular way to talk about it. Nobody is only one, and none is better than another.",
          "Люди чувствуют заботу по-разному. Эти пять языков: популярный способ об этом говорить. Никто не бывает только одним, и ни один не лучше другого."
        )}
      </p>
      <div className="guide-grid">
        {loveKeys.map((key) => {
          const g = loveGuide[key];
          return (
            <article className="guide-card" key={key}>
              <div className="card-head">
                <span className="badge-ico rose"><Icon name={loveMeta[key].icon} size={22} /></span>
                <h3>{pick(loveMeta[key].name)}</h3>
              </div>
              <p>{pick(g.about)}</p>
              <p className="guide-label">{t("What it can look like", "Как это может выглядеть")}</p>
              <ul>
                {g.examples.map((e) => (
                  <li key={e[0]}>{pick(e)}</li>
                ))}
              </ul>
              <p className="guide-note good"><b>{t("Feels loved when", "Чувствует любовь, когда")}</b> {pick(g.lovedWhen)}</p>
              <p className="guide-note"><b>{t("Can feel hurt when", "Может расстраиваться, когда")}</b> {pick(g.hurtWhen)}</p>
            </article>
          );
        })}
      </div>
    </details>
  );
}
