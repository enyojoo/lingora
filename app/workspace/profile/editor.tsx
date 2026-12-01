"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { translator, type Mode } from "../../../lib/demo";
import { Icon } from "../../icons";
import { Select } from "../../select";
import { preferences } from "../actions";
import { Swap } from "../../swap-label";
import { maxDay, monthDay, monthName } from "../../../lib/couple";
import {
  OTHER,
  foods,
  goals,
  interests as interestOptions,
  labelFor,
  schedules,
  type Option,
} from "../../../lib/profile-options";

export type ProfileValues = {
  display_name: string;
  preferred_address: string;
  mode: string;
  theme: string;
  preferred_minutes: number;
  learning_goal: string;
  study_schedule: string;
  favourite_food: string;
  interests: string;
  share_presence: boolean;
  share_progress: boolean;
  birth_month: number | null;
  birth_day: number | null;
  birth_year: number | null;
  share_birthday: boolean;
  /** False until the partner-page migration has been applied: the fields are hidden. */
  birthday_ready: boolean;
};

function Choice({
  name,
  label,
  options,
  value,
  mode,
  max,
}: {
  name: string;
  label: string;
  options: Option[];
  value: string;
  mode: Mode;
  max: number;
}) {
  const t = translator(mode);
  const show = (o: Option) => (mode === "ru" ? o[2] : o[1]);
  const match = options.find((o) => o[1] === value);
  const [choice, setChoice] = useState(match ? match[0] : value ? OTHER : "");
  const [other, setOther] = useState(match ? "" : value);
  const final = choice === OTHER ? other : (options.find((o) => o[0] === choice)?.[1] ?? "");
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <input type="hidden" name={name} value={final} />
      <Select
        label={label}
        value={choice}
        onChange={setChoice}
        options={[
          { value: "", label: t("Not set", "Не выбрано") },
          ...options.map((o) => ({ value: o[0], label: show(o) })),
          { value: OTHER, label: t("Something else…", "Другое…") },
        ]}
      />
      {choice === OTHER && (
        <input
          className="text-input"
          value={other}
          maxLength={max}
          aria-label={label}
          placeholder={t("Type your own", "Напишите своё")}
          onChange={(e) => setOther(e.target.value)}
        />
      )}
    </div>
  );
}

function Chips({ mode, value }: { mode: Mode; value: string }) {
  const t = translator(mode);
  const parts = value.split(/\s*,\s*/).filter(Boolean);
  const known = parts.filter((p) => interestOptions.some((o) => o[1] === p));
  const [picked, setPicked] = useState<string[]>(known);
  const [other, setOther] = useState(parts.filter((p) => !known.includes(p)).join(", "));
  const final = [...picked, ...(other.trim() ? [other.trim()] : [])].join(", ").slice(0, 180);
  const show = (o: Option) => (mode === "ru" ? o[2] : o[1]);
  return (
    <div className="field">
      <span className="field-label" id="interests-label">{t("Interests", "Интересы")}</span>
      <input type="hidden" name="interests" value={final} />
      <div className="chips" role="group" aria-labelledby="interests-label">
        {interestOptions.map((o) => (
          <button
            key={o[0]}
            type="button"
            className="pill"
            aria-pressed={picked.includes(o[1])}
            onClick={() =>
              setPicked(picked.includes(o[1]) ? picked.filter((x) => x !== o[1]) : [...picked, o[1]])
            }
          >
            {show(o)}
          </button>
        ))}
      </div>
      <input
        className="text-input"
        value={other}
        maxLength={80}
        aria-label={t("Anything else", "Что-то ещё")}
        placeholder={t("Anything else?", "Что-то ещё?")}
        onChange={(e) => setOther(e.target.value)}
      />
    </div>
  );
}

export function ProfileEditor({
  mode,
  email,
  values,
  native,
  nativeLocked,
}: {
  mode: Mode;
  email: string;
  values: ProfileValues;
  native: "en" | "ru" | null;
  nativeLocked: boolean;
}) {
  const t = translator(mode);
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [version, setVersion] = useState(0);
  const [pending, start] = useTransition();
  const [bMonth, setBMonth] = useState(values.birth_month ? String(values.birth_month) : "");
  const [bDay, setBDay] = useState(values.birth_day ? String(values.birth_day) : "");
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const ru = mode === "ru";
  const none = t("Not set", "Не указано");
  const goalText = labelFor(goals, values.learning_goal, ru) || none;
  const scheduleText = labelFor(schedules, values.study_schedule, ru) || none;
  const foodText = labelFor(foods, values.favourite_food, ru) || none;
  const interestText =
    values.interests
      .split(/\s*,\s*/)
      .filter(Boolean)
      .map((i) => labelFor(interestOptions, i, ru))
      .join(", ") || none;
  const birthdayText = values.birth_month && values.birth_day
    ? monthDay(values.birth_month, values.birth_day, ru) + (values.birth_year ? " " + values.birth_year : "")
    : none;
  const modeText = { ru: "Русский", en: "English" }[values.mode as "ru"] ?? "English";
  const themeText = { auto: t("System", "Системное"), light: t("Light", "Светлое"), dark: t("Dark", "Тёмное") }[values.theme as "auto"] ?? values.theme;
  const rows: [string, string][] = [
    [t("Display name", "Имя"), values.display_name || none],
    [t("What your partner calls you", "Как к вам обращается партнёр"), values.preferred_address || none],
    [t("First language", "Родной язык"), native === "en" ? "English" : native === "ru" ? "Русский" : none],
    [t("Interface language", "Язык интерфейса"), modeText],
    [t("Theme", "Оформление"), themeText],
    [t("Usual lesson length", "Обычная длительность урока"), values.preferred_minutes + " " + t("min", "мин")],
    [t("Show my online status", "Показывать, что я в сети"), values.share_presence ? t("Yes", "Да") : t("No", "Нет")],
    [t("Share my study activity with my teacher", "Показывать преподавателю мою учёбу"), values.share_progress ? t("Yes", "Да") : t("No", "Нет")],
    [t("Learning goal", "Цель обучения"), goalText],
    [t("Study rhythm", "Ритм занятий"), scheduleText],
    [t("Favourite dish for café practice", "Любимое блюдо для практики в кафе"), foodText],
    [t("Interests", "Интересы"), interestText],
    ...(values.birthday_ready
      ? ([
          [t("Birthday", "День рождения"), birthdayText],
          [t("Show my birthday to my partner", "Показывать день рождения партнёру"), values.share_birthday ? t("Yes", "Да") : t("No", "Нет")],
        ] as [string, string][])
      : []),
  ];
  return (
    <section className="panel profile-card" aria-live="polite">
      <div className="between">
        <h2>{editing ? t("Edit profile", "Редактирование профиля") : t("About you", "О вас")}</h2>
        {!editing && (
          <button onClick={() => { setStatus("idle"); setBMonth(values.birth_month ? String(values.birth_month) : ""); setBDay(values.birth_day ? String(values.birth_day) : ""); setEditing(true); }}>
            <Icon name="edit" size={18} /> {t("Edit", "Изменить")}
          </button>
        )}
      </div>
      {status === "saved" && !editing && (
        <p role="status" className="feedback good">{t("Saved", "Сохранено")}</p>
      )}
      {!editing ? (
        <dl className="facts">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
          <div>
            <dt>{t("Email", "Электронная почта")}</dt>
            <dd>{email}</dd>
          </div>
        </dl>
      ) : (
        <form
          key={version}
          className="settings"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            start(async () => {
              try {
                await preferences(data);
                setEditing(false);
                setStatus("saved");
                router.refresh();
              } catch {
                setStatus("error");
              }
            });
          }}
        >
          <label>
            {t("Display name", "Имя")}
            <input name="display_name" maxLength={80} defaultValue={values.display_name} />
          </label>
          <label>
            {t("What should your partner call you?", "Как к вам обращаться партнёру?")}
            <input name="preferred_address" maxLength={80} defaultValue={values.preferred_address} />
          </label>
          <div className="field">
            <span className="field-label">{t("First language", "Родной язык")}</span>
            <Select
              name="native"
              label={t("First language", "Родной язык")}
              defaultValue={native ?? "en"}
              disabled={nativeLocked}
              options={[{ value: "en", label: "English" }, { value: "ru", label: "Русский" }]}
            />
            {nativeLocked && (
              <small className="hint" style={{ textAlign: "left" }}>
                {t("Fixed once your partner has joined.", "Нельзя менять, когда партнёр уже в паре.")}
              </small>
            )}
          </div>
          <div className="field">
            <span className="field-label">{t("Interface language", "Язык интерфейса")}</span>
            <Select
              name="mode"
              label={t("Interface language", "Язык интерфейса")}
              defaultValue={values.mode}
              options={[
                { value: "ru", label: "Русский" },
                { value: "en", label: "English" },
              ]}
            />
          </div>
          <div className="field">
            <span className="field-label">{t("Theme", "Оформление")}</span>
            <Select
              name="theme"
              label={t("Theme", "Оформление")}
              defaultValue={values.theme}
              options={[
                { value: "auto", label: t("System", "Системное") },
                { value: "light", label: t("Light", "Светлое") },
                { value: "dark", label: t("Dark", "Тёмное") },
              ]}
            />
          </div>
          <div className="field">
            <span className="field-label">{t("Usual lesson length", "Обычная длительность урока")}</span>
            <Select
              name="preferred_minutes"
              label={t("Usual lesson length", "Обычная длительность урока")}
              defaultValue={String(values.preferred_minutes)}
              options={[
                { value: "45", label: "45 " + t("min", "мин") },
                { value: "30", label: "30 " + t("min", "мин") },
              ]}
            />
          </div>
          <div className="field">
            <span className="field-label">{t("Show my online status to my partner", "Показывать партнёру, что я в сети")}</span>
            <Select
              name="share_presence"
              label={t("Show my online status", "Показывать, что я в сети")}
              defaultValue={values.share_presence ? "yes" : "no"}
              options={[
                { value: "yes", label: t("Yes", "Да") },
                { value: "no", label: t("No", "Нет") },
              ]}
            />
          </div>
          <div className="field">
            <span className="field-label">{t("Share my study activity with my teacher", "Показывать преподавателю мою учёбу")}</span>
            <Select
              name="share_progress"
              label={t("Share my study activity", "Показывать мою учёбу")}
              defaultValue={values.share_progress ? "yes" : "no"}
              options={[
                { value: "yes", label: t("Yes", "Да") },
                { value: "no", label: t("No", "Нет") },
              ]}
            />
            <small className="hint" style={{ textAlign: "left" }}>
              {t(
                "When you are the learner: which days you studied, lessons finished and words that need practice. Never your notes, answers or recordings.",
                "Когда вы учитесь: в какие дни вы занимались, сколько уроков пройдено и какие слова стоит повторить. Никогда не заметки, ответы и записи."
              )}
            </small>
          </div>
          {values.birthday_ready && (
            <>
              <div className="field">
                <span className="field-label">{t("Birthday", "День рождения")}</span>
                <div className="birthday-row">
                  <Select
                    name="birth_month"
                    label={t("Month", "Месяц")}
                    value={bMonth}
                    onChange={(m) => {
                      setBMonth(m);
                      // A day that month does not have (30 February) is dropped rather than saved wrong.
                      if (Number(bDay) > maxDay(Number(m))) setBDay("");
                    }}
                    options={[
                      { value: "", label: t("Month", "Месяц") },
                      ...Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: monthName(i + 1, ru) })),
                    ]}
                  />
                  <Select
                    name="birth_day"
                    label={t("Day", "День")}
                    value={bDay}
                    onChange={setBDay}
                    options={[
                      { value: "", label: t("Day", "День") },
                      ...Array.from({ length: bMonth ? maxDay(Number(bMonth)) : 31 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })),
                    ]}
                  />
                  <input
                    className="text-input"
                    name="birth_year"
                    inputMode="numeric"
                    pattern="(19|20)[0-9]{2}"
                    maxLength={4}
                    defaultValue={values.birth_year ?? ""}
                    aria-label={t("Year (optional)", "Год (необязательно)")}
                    placeholder={t("Year (optional)", "Год (необязательно)")}
                  />
                </div>
                <small className="hint" style={{ textAlign: "left" }}>
                  {t(
                    "Your partner is reminded a week before and on the day. Leave the year out if you prefer: it is never needed.",
                    "Партнёр получит напоминание за неделю и в сам день. Год можно не указывать: он не нужен."
                  )}
                </small>
              </div>
              <div className="field">
                <span className="field-label">{t("Show my birthday to my partner", "Показывать день рождения партнёру")}</span>
                <Select
                  name="share_birthday"
                  label={t("Show my birthday", "Показывать день рождения")}
                  defaultValue={values.share_birthday ? "yes" : "no"}
                  options={[
                    { value: "yes", label: t("Yes", "Да") },
                    { value: "no", label: t("No", "Нет") },
                  ]}
                />
              </div>
            </>
          )}
          <Choice name="learning_goal" label={t("Learning goal", "Цель обучения")} options={goals} value={values.learning_goal} mode={mode} max={180} />
          <Choice name="study_schedule" label={t("Study rhythm", "Ритм занятий")} options={schedules} value={values.study_schedule} mode={mode} max={120} />
          <Choice name="favourite_food" label={t("Favourite dish for café practice", "Любимое блюдо для практики в кафе")} options={foods} value={values.favourite_food} mode={mode} max={80} />
          <Chips mode={mode} value={values.interests} />
          <div className="row">
            <button className="primary" disabled={pending} aria-busy={pending}>
              <Icon name="check" size={18} /> <Swap on={pending} idle={t("Save", "Сохранить")} active={t("Saving…", "Сохраняем…")} />
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => { setEditing(false); setStatus("idle"); setVersion(version + 1); setBMonth(values.birth_month ? String(values.birth_month) : ""); setBDay(values.birth_day ? String(values.birth_day) : ""); }}
            >
              {t("Cancel", "Отмена")}
            </button>
          </div>
          {status === "error" && (
            <p role="alert" className="feedback try">{t("Could not save. Try again.", "Не удалось сохранить. Попробуйте ещё раз.")}</p>
          )}
        </form>
      )}
    </section>
  );
}
