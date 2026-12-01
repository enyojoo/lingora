"use client";
import { useEffect, useId, useRef, useState } from "react";
import { translator, type Mode } from "../lib/demo";
import { Icon } from "./icons";

/** Length first: it is what actually makes a password hard to guess. */
export function passwordStrength(value: string): 0 | 1 | 2 | 3 {
  if (!value) return 0;
  if (value.length < 10) return 1;
  const kinds = [/[a-zа-яё]/, /[A-ZА-ЯЁ]/, /\d/, /[^A-Za-zА-Яа-яЁё\d]/].filter((r) => r.test(value)).length;
  return value.length >= 14 || kinds >= 3 ? 3 : 2;
}

/**
 * Password input with a show/hide button, a Caps Lock warning and, for new passwords, a live length
 * check and strength meter. Plain `name`d input, so it works inside any form or server action.
 */
export function PasswordField({
  label,
  mode,
  name = "password",
  autoComplete,
  newPassword = false,
  minLength = 10,
  invalid = false,
  focusSignal = 0,
  action,
}: {
  label: string;
  mode: Mode;
  name?: string;
  autoComplete: "current-password" | "new-password";
  /** Shows the requirement and strength meter. */
  newPassword?: boolean;
  minLength?: number;
  invalid?: boolean;
  /** Bumping this number puts the cursor back in the field (after a failed sign-in). */
  focusSignal?: number;
  /** Something shown at the right of the label, such as "Forgot password?". */
  action?: React.ReactNode;
}) {
  const t = translator(mode);
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);
  const [caps, setCaps] = useState(false);
  const [value, setValue] = useState("");
  const strength = passwordStrength(value);

  useEffect(() => {
    if (focusSignal) ref.current?.focus();
  }, [focusSignal]);

  // Hide it again whenever the form is sent, and when the page is put away.
  useEffect(() => {
    const form = ref.current?.form;
    const hide = () => setVisible(false);
    form?.addEventListener("submit", hide);
    window.addEventListener("pagehide", hide);
    return () => {
      form?.removeEventListener("submit", hide);
      window.removeEventListener("pagehide", hide);
    };
  }, []);

  const strengthText = [
    "",
    t("Too short", "Слишком короткий"),
    t("Good enough", "Подойдёт"),
    t("Strong", "Надёжный"),
  ][strength];
  const lengthOk = value.length >= minLength;

  return (
    <div className="password-field">
      <div className="password-label">
        <label htmlFor={id}>{label}</label>
        {action}
      </div>
      <div className="password-box">
        <input
          ref={ref}
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          required
          minLength={minLength}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          aria-invalid={invalid || undefined}
          aria-describedby={newPassword ? id + "-hint" : caps ? id + "-caps" : undefined}
          onChange={(e) => {
            setValue(e.target.value);
            e.target.setCustomValidity("");
          }}
          onInvalid={(e) => {
            const input = e.currentTarget;
            if (input.validity.valueMissing) input.setCustomValidity(t("Enter your password.", "Введите пароль."));
            else if (input.validity.tooShort)
              input.setCustomValidity(t(`Use at least ${minLength} characters.`, `Не менее ${minLength} символов.`));
          }}
          onKeyDown={(e) => setCaps(e.getModifierState("CapsLock"))}
          onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))}
          onBlur={() => setCaps(false)}
        />
        <button
          type="button"
          className="password-toggle"
          aria-pressed={visible}
          aria-label={visible ? t("Hide password", "Скрыть пароль") : t("Show password", "Показать пароль")}
          title={visible ? t("Hide password", "Скрыть пароль") : t("Show password", "Показать пароль")}
          // Keep the keyboard open on phones: the field keeps focus while the eye is tapped.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setVisible((v) => !v)}
        >
          <Icon name={visible ? "eyeoff" : "eye"} size={20} />
        </button>
      </div>
      {caps && (
        <small id={id + "-caps"} className="password-caps" role="status">
          {t("Caps Lock is on", "Включён Caps Lock")}
        </small>
      )}
      {newPassword && (
        <div id={id + "-hint"} className="password-hint">
          <div className="password-meter" aria-hidden="true" data-level={strength}>
            <i />
            <i />
            <i />
          </div>
          <small className={lengthOk ? "ok" : undefined}>
            <Icon name={lengthOk ? "check" : "lock"} size={14} />{" "}
            {t(`At least ${minLength} characters`, `Не менее ${minLength} символов`)}
            {strengthText && lengthOk ? " · " + strengthText : ""}
          </small>
        </div>
      )}
    </div>
  );
}
