import { Icon } from "../../icons";
import {
  levelOf,
  loveMeta,
  traitKeys,
  traitMeta,
  type LoveKey,
  type TraitKey,
} from "../../../lib/insights";
import type { Mode } from "../../../lib/demo";

const pick = (mode: Mode, p: readonly [string, string]) => (mode === "ru" ? p[1] : p[0]);

export function LoveList({ mode, order, note, give }: { mode: Mode; order: LoveKey[]; note?: string; give?: LoveKey[] | null }) {
  const t = (en: string, ru: string) => (mode === "ru" ? ru : en);
  return (
    <div className="love-list">
      <ol>
        {order.map((key, i) => (
          <li key={key} className={"love-row r" + i}>
            <span className="love-rank">{i + 1}</span>
            <Icon name={loveMeta[key].icon} size={22} />
            <span className="love-text">
              <b>{pick(mode, loveMeta[key].name)}</b>
              <small>{pick(mode, loveMeta[key].blurb)}</small>
            </span>
          </li>
        ))}
      </ol>
      {give && (
        <p className="hint" style={{ textAlign: "left" }}>
          {t("Tends to show love through:", "Проявляет любовь через:")}{" "}
          {give.slice(0, 2).map((k) => pick(mode, loveMeta[k].name)).join(", ")}
        </p>
      )}
      {note && <blockquote className="note-bubble"><p className="preserve">{note}</p></blockquote>}
    </div>
  );
}

export function TraitBars({ mode, scores, compact }: { mode: Mode; scores: Record<TraitKey, number>; compact?: boolean }) {
  return (
    <div className="traits">
      {traitKeys.map((k) => {
        const level = levelOf(scores[k]);
        return (
          <div className="trait" key={k}>
            <div className="between">
              <b>{pick(mode, traitMeta[k].name)}</b>
              <small>{scores[k]}</small>
            </div>
            <div className="bar" role="img" aria-label={pick(mode, traitMeta[k].name) + " " + scores[k] + "/100"}>
              <i style={{ width: scores[k] + "%" }} />
            </div>
            <p>{pick(mode, traitMeta[k].levels[level])}</p>
            {!compact && (
              <p className="helps">
                <Icon name="idea" size={14} /> {pick(mode, traitMeta[k].helps[level])}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** The top language as a feature block, the next two as chips, the rest on demand. */
export function LoveSummary({ mode, order, give, note }: { mode: Mode; order: LoveKey[]; give?: LoveKey[] | null; note?: string }) {
  const t = (en: string, ru: string) => (mode === "ru" ? ru : en);
  const top = order[0];
  return (
    <div className="love-summary">
      <div className="love-top">
        <span className="badge-ico rose big"><Icon name={loveMeta[top].icon} size={30} /></span>
        <div>
          <small>{t("Feels most loved through", "Лучше всего чувствует любовь через")}</small>
          <strong>{pick(mode, loveMeta[top].name)}</strong>
          <span>{pick(mode, loveMeta[top].blurb)}</span>
        </div>
      </div>
      <div className="chips">
        {order.slice(1, 3).map((k, i) => (
          <span className="chip" key={k}>{i + 2} · {pick(mode, loveMeta[k].name)}</span>
        ))}
      </div>
      {give && (
        <p className="hint" style={{ textAlign: "left", margin: 0 }}>
          {t("Tends to show love through", "Сам проявляет любовь через")}: {give.slice(0, 2).map((k) => pick(mode, loveMeta[k].name)).join(", ")}
        </p>
      )}
      {note && <blockquote className="note-bubble"><p className="preserve">{note}</p></blockquote>}
      <details>
        <summary>{t("See all five", "Показать все пять")}</summary>
        <LoveList mode={mode} order={order} />
      </details>
    </div>
  );
}

/** Five slim bars, with the full descriptions one tap away. */
export function TraitSummary({ mode, scores }: { mode: Mode; scores: Record<TraitKey, number> }) {
  const t = (en: string, ru: string) => (mode === "ru" ? ru : en);
  return (
    <div className="trait-summary">
      {traitKeys.map((k) => (
        <div className="mini-trait" key={k}>
          <span>{pick(mode, traitMeta[k].name)}</span>
          <div className="bar" role="img" aria-label={pick(mode, traitMeta[k].name) + " " + scores[k] + "/100"}><i style={{ width: scores[k] + "%" }} /></div>
        </div>
      ))}
      <details>
        <summary>{t("What this means day to day", "Что это значит в повседневной жизни")}</summary>
        <TraitBars mode={mode} scores={scores} />
      </details>
    </div>
  );
}
