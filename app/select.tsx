"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "./icons";

export type SelectOption = { value: string; label: string; group?: string };

/** Accessible custom dropdown (combobox + listbox). Works inside forms via a hidden input. */
export function Select({
  name,
  value,
  defaultValue,
  onChange,
  options,
  label,
  disabled,
}: {
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  options: SelectOption[];
  label: string;
  disabled?: boolean;
}) {
  const [inner, setInner] = useState(defaultValue ?? options[0]?.value ?? "");
  const current = value ?? inner;
  const selected = Math.max(0, options.findIndex((o) => o.value === current));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(selected);
  const [up, setUp] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const uid = useId();
  const listId = uid + "-list";

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", down);
    return () => document.removeEventListener("mousedown", down);
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(uid + "-" + active)?.scrollIntoView({ block: "nearest" });
  }, [open, active, uid]);

  function show() {
    if (disabled) return;
    const r = trigger.current?.getBoundingClientRect();
    if (r) {
      const below = window.innerHeight - r.bottom - 90;
      setUp(below < 260 && r.top > below);
    }
    setActive(selected);
    setOpen(true);
  }
  function pick(i: number) {
    const next = options[i];
    if (!next) return;
    setInner(next.value);
    onChange?.(next.value);
    setOpen(false);
    trigger.current?.focus();
  }
  function onKey(e: React.KeyboardEvent) {
    const last = options.length - 1;
    if (e.key === "Tab") return setOpen(false);
    if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        setOpen(false);
      }
      return;
    }
    if (["ArrowDown", "ArrowUp", "Home", "End", "Enter", " "].includes(e.key)) e.preventDefault();
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) show();
      return;
    }
    if (e.key === "ArrowDown") setActive((a) => Math.min(last, a + 1));
    else if (e.key === "ArrowUp") setActive((a) => Math.max(0, a - 1));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(last);
    else if (e.key === "Enter" || e.key === " ") pick(active);
    else if (e.key.length === 1) {
      const now = Date.now();
      typed.current.text = now - typed.current.at > 700 ? e.key : typed.current.text + e.key;
      typed.current.at = now;
      const q = typed.current.text.toLowerCase();
      const hit = options.findIndex((o) => o.label.toLowerCase().startsWith(q));
      if (hit >= 0) setActive(hit);
    }
  }

  const headers = options.map((o, i) => (o.group && o.group !== options[i - 1]?.group ? o.group : null));
  return (
    <div className={"select" + (open ? " open" : "")} ref={root}>
      {name && <input type="hidden" name={name} value={current} />}
      <button
        ref={trigger}
        type="button"
        role="combobox"
        className="select-trigger"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? uid + "-" + active : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
      >
        <span className="select-value">{options[selected]?.label}</span>
        <Icon name="chevron" size={18} className="select-chevron" />
      </button>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          className={"select-pop" + (up ? " up" : "")}
          // Inside a <label>, a click here would be forwarded to the trigger and reopen the list.
          onClick={(e) => e.preventDefault()}
        >
          {options.map((o, i) => {
            const header = headers[i];
            return (
              <li key={o.value} role="presentation">
                {header && <p className="select-group" role="presentation">{header}</p>}
                <div
                  id={uid + "-" + i}
                  role="option"
                  aria-selected={i === selected}
                  className={"select-opt" + (i === active ? " active" : "") + (i === selected ? " chosen" : "")}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(i)}
                >
                  <span>{o.label}</span>
                  {i === selected && <Icon name="check" size={18} />}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Lesson dropdown options grouped by month; ids look like ru-en-013. */
export function lessonOptions(
  lessons: { id: string; en: string; ru: string }[],
  t: (en: string, ru: string) => string
): SelectOption[] {
  return lessons.map((l) => {
    const n = Number(l.id.slice(-3)) || 0;
    return {
      value: l.id,
      label: n + " · " + t(l.en, l.ru),
      group: t("Month", "Месяц") + " " + Math.ceil(n / 12),
    };
  });
}
