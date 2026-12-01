"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "./icons";
import { translator, type Mode } from "../lib/demo";
import { addDays, addMonths, clampDay, dayOf, isDay, monthGrid } from "../lib/calendar";
import { monthName } from "../lib/couple";

type View = "days" | "months" | "years";

/**
 * A date field that looks like the rest of the app: a button that opens a calendar in the app's own colours
 * (a sheet at the bottom of the screen on phones). Works inside forms through a hidden input holding
 * "YYYY-MM-DD", or an empty string when nothing is chosen.
 */
export function DatePicker({
  name,
  value,
  defaultValue = "",
  onChange,
  min,
  max,
  today,
  label,
  mode,
  placeholder,
  clearable = false,
  disabled,
}: {
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  min?: string;
  max?: string;
  /** Today's day for the person (marked in the calendar and offered as a shortcut). */
  today: string;
  label: string;
  mode: Mode;
  placeholder?: string;
  clearable?: boolean;
  disabled?: boolean;
}) {
  const t = translator(mode);
  const ru = mode === "ru";
  const [inner, setInner] = useState(defaultValue);
  const current = value ?? inner;
  const chosen = isDay(current) ? current : "";
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("days");
  // The day the keyboard is on, which also decides which month, year or run of years is showing.
  const [cursor, setCursor] = useState(chosen || clampDay(today, min, max));
  const [right, setRight] = useState(false);
  const [up, setUp] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const uid = useId();
  const inRange = (d: string) => (!min || d >= min) && (!max || d <= max);

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", down);
    return () => document.removeEventListener("mousedown", down);
  }, [open]);

  // Keep keyboard focus on the day (or month, or year) the cursor is on.
  useEffect(() => {
    if (open) pop.current?.querySelector<HTMLElement>("[data-focus='true']")?.focus({ preventScroll: true });
  }, [open, view, cursor]);

  function show() {
    if (disabled) return;
    const r = trigger.current?.getBoundingClientRect();
    if (r) {
      setRight(r.left + 320 > window.innerWidth - 8 && r.right - 320 > 8);
      const below = window.innerHeight - r.bottom;
      setUp(below < 400 && r.top > below);
    }
    setCursor(chosen || clampDay(today, min, max));
    setView("days");
    setOpen(true);
  }
  function close(refocus = true) {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  }
  function choose(day: string) {
    if (!inRange(day)) return;
    setInner(day);
    onChange?.(day);
    close();
  }
  function clear() {
    setInner("");
    onChange?.("");
    close();
  }
  const year = Number(cursor.slice(0, 4));
  const month = Number(cursor.slice(5, 7));
  const fmt = (style: "medium" | "long") =>
    chosen ? new Date(chosen + "T00:00:00Z").toLocaleDateString(ru ? "ru-RU" : "en-GB", { dateStyle: style, timeZone: "UTC" }) : "";
  // Shown short so it fits a narrow column; the full date is read out to screen readers.
  const text = fmt("medium");
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(ru ? "ru-RU" : "en-GB", { weekday: "short", timeZone: "UTC" })
  );
  const step = (day: string) => setCursor(clampDay(day, min, max));
  const first = Math.floor(year / 12) * 12;

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      return close();
    }
    if (e.key === "Tab") return close(false);
    const days = view === "days";
    const moves: Record<string, string> = days
      ? {
          ArrowLeft: addDays(cursor, -1),
          ArrowRight: addDays(cursor, 1),
          ArrowUp: addDays(cursor, -7),
          ArrowDown: addDays(cursor, 7),
          PageUp: addMonths(cursor, -1),
          PageDown: addMonths(cursor, 1),
          Home: addDays(cursor, -((new Date(cursor + "T00:00:00Z").getUTCDay() + 6) % 7)),
          End: addDays(cursor, 6 - ((new Date(cursor + "T00:00:00Z").getUTCDay() + 6) % 7)),
        }
      : view === "months"
        ? { ArrowLeft: addMonths(cursor, -1), ArrowRight: addMonths(cursor, 1), ArrowUp: addMonths(cursor, -3), ArrowDown: addMonths(cursor, 3) }
        : { ArrowLeft: addMonths(cursor, -12), ArrowRight: addMonths(cursor, 12), ArrowUp: addMonths(cursor, -48), ArrowDown: addMonths(cursor, 48) };
    if (moves[e.key]) {
      e.preventDefault();
      step(moves[e.key]);
    }
  }

  const title =
    view === "days" ? `${monthName(month, ru)} ${year}` : view === "months" ? String(year) : `${first} – ${first + 11}`;
  const back = () => step(view === "days" ? addMonths(cursor, -1) : view === "months" ? addMonths(cursor, -12) : addMonths(cursor, -144));
  const forward = () => step(view === "days" ? addMonths(cursor, 1) : view === "months" ? addMonths(cursor, 12) : addMonths(cursor, 144));
  const canBack = !min || (view === "days" ? dayOf(year, month, 1) > min : view === "months" ? `${year}-01-01` > min : `${first}-01-01` > min);
  const canForward = !max || (view === "days" ? addMonths(dayOf(year, month, 1), 1) <= max : view === "months" ? `${year + 1}-01-01` <= max : `${first + 12}-01-01` <= max);

  return (
    <div className={"select date-field" + (open ? " open" : "")} ref={root}>
      {name && <input type="hidden" name={name} value={chosen} />}
      <button
        ref={trigger}
        type="button"
        className="select-trigger"
        aria-label={label + (text ? ": " + fmt("long") : "")}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={uid + "-pop"}
        disabled={disabled}
        onClick={() => (open ? close(false) : show())}
        onKeyDown={(e) => {
          if (!open && e.key === "ArrowDown") {
            e.preventDefault();
            show();
          }
        }}
      >
        <span className={"select-value" + (text ? "" : " blank")}>{text || placeholder || t("Pick a day", "Выберите день")}</span>
        <Icon name="calendar" size={18} className="select-chevron" />
      </button>
      {open && (
        <>
          <div className="date-backdrop" onClick={() => close(false)} />
          <div
            id={uid + "-pop"}
            ref={pop}
            role="dialog"
            aria-label={label}
            className={"date-pop" + (right ? " right" : "") + (up ? " up" : "")}
            onKeyDown={onKey}
            // Inside a <label>, a click here would be forwarded to the trigger and toggle the calendar.
            onClick={(e) => e.preventDefault()}
          >
            <div className="date-head">
              <button
                type="button"
                className="date-title"
                aria-live="polite"
                onClick={() => setView(view === "days" ? "months" : view === "months" ? "years" : "days")}
              >
                {title} <Icon name="chevron" size={16} />
              </button>
              <button type="button" className="date-nav" aria-label={t("Previous", "Назад")} disabled={!canBack} onClick={back}>
                <Icon name="chevron" size={18} className="turn-left" />
              </button>
              <button type="button" className="date-nav" aria-label={t("Next", "Вперёд")} disabled={!canForward} onClick={forward}>
                <Icon name="chevron" size={18} className="turn-right" />
              </button>
            </div>
            {view === "days" && (
              <div role="grid" aria-label={title}>
                <div className="date-week" aria-hidden="true">
                  {weekdays.map((w) => (
                    <span key={w}>{w}</span>
                  ))}
                </div>
                <div className="date-days">
                  {monthGrid(year, month).map(({ day, inMonth }) => {
                    const on = day === chosen;
                    return (
                      <button
                        key={day}
                        type="button"
                        role="gridcell"
                        data-focus={day === cursor}
                        tabIndex={day === cursor ? 0 : -1}
                        className={"date-day" + (inMonth ? "" : " out") + (on ? " picked" : "") + (day === today ? " now" : "")}
                        aria-selected={on}
                        aria-current={day === today ? "date" : undefined}
                        aria-label={new Date(day + "T00:00:00Z").toLocaleDateString(ru ? "ru-RU" : "en-GB", { dateStyle: "full", timeZone: "UTC" })}
                        disabled={!inRange(day)}
                        onClick={() => choose(day)}
                      >
                        {Number(day.slice(8))}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {view === "months" && (
              <div className="date-grid">
                {Array.from({ length: 12 }, (_, i) => {
                  const start = dayOf(year, i + 1, 1);
                  const end = addDays(addMonths(start, 1), -1);
                  const off = (min && end < min) || (max && start > max);
                  return (
                    <button
                      key={i}
                      type="button"
                      data-focus={i + 1 === month}
                      tabIndex={i + 1 === month ? 0 : -1}
                      className={"date-cell" + (chosen.startsWith(`${year}-${String(i + 1).padStart(2, "0")}`) ? " picked" : "")}
                      disabled={Boolean(off)}
                      onClick={() => {
                        setCursor(clampDay(dayOf(year, i + 1, Math.min(Number(cursor.slice(8)), 28)), min, max));
                        setView("days");
                      }}
                    >
                      {monthName(i + 1, ru).slice(0, 3)}
                    </button>
                  );
                })}
              </div>
            )}
            {view === "years" && (
              <div className="date-grid">
                {Array.from({ length: 12 }, (_, i) => {
                  const y = first + i;
                  const off = (min && `${y}-12-31` < min) || (max && `${y}-01-01` > max) || y < 1900 || y > 2100;
                  return (
                    <button
                      key={y}
                      type="button"
                      data-focus={y === year}
                      tabIndex={y === year ? 0 : -1}
                      className={"date-cell" + (chosen.startsWith(String(y)) ? " picked" : "")}
                      disabled={Boolean(off)}
                      onClick={() => {
                        setCursor(clampDay(addMonths(dayOf(y, month, 1), 0), min, max));
                        setView("months");
                      }}
                    >
                      {y}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="date-foot">
              {clearable && chosen ? (
                <button type="button" onClick={clear}>{t("Clear", "Очистить")}</button>
              ) : (
                <span />
              )}
              <button type="button" disabled={!inRange(today)} onClick={() => choose(today)}>
                {t("Today", "Сегодня")}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
