"use client";
import Link from "next/link";
import { useActionState } from "react";
import { signIn, signUp } from "./actions";
import { emptyAuth, type AuthState } from "./auth-state";
import { translator, type Mode } from "../../lib/demo";
import { PasswordField } from "../password-field";
import { BusySubmit } from "../busy-submit";
import { Icon } from "../icons";

function messages(mode: Mode): Record<NonNullable<AuthState["error"]>, string> {
  const t = translator(mode);
  return {
    denied: t("That email and password do not match. Check them and try again.", "Почта и пароль не совпадают. Проверьте и попробуйте ещё раз."),
    limited: t("Too many attempts. Wait a minute and try again.", "Слишком много попыток. Подождите минуту и попробуйте снова."),
    failed: t("Something went wrong on our side. Try again in a moment.", "Что-то пошло не так у нас. Попробуйте через минуту."),
    name: t("Add your name so your partner knows who you are.", "Добавьте имя, чтобы партнёр знал, кто вы."),
    native: t("Choose the language you speak first.", "Выберите язык, на котором вы говорите с детства."),
    short: t("The password needs at least 10 characters.", "Пароль должен быть не короче 10 символов."),
    consent: t("Please tick the privacy box to continue.", "Отметьте согласие, чтобы продолжить."),
    weak: t("That password is too easy to guess. Try a longer one, or a few unrelated words.", "Этот пароль слишком простой. Возьмите подлиннее или из нескольких не связанных слов."),
    closed: t("New accounts are not open on this server yet.", "Регистрация на этом сервере пока закрыта."),
  };
}

function ErrorLine({ id, text }: { id: string; text: string | null }) {
  if (!text) return null;
  return (
    <p id={id} role="alert" className="feedback try auth-error">
      <Icon name="help" size={18} /> {text}
    </p>
  );
}

export function SignInForm({ mode, next }: { mode: Mode; next: string }) {
  const t = translator(mode);
  const [state, action] = useActionState(signIn, emptyAuth);
  const error = state.error ? messages(mode)[state.error] : null;
  return (
    <form className="panel settings" action={action} noValidate={false}>
      <input type="hidden" name="next" value={next} />
      <label>
        {t("Email", "Электронная почта")}
        <input
          // A new key after each failure puts the typed email back (React clears the form after an action).
          key={state.n}
          type="email"
          name="email"
          required
          defaultValue={state.email}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          inputMode="email"
          enterKeyHint="next"
          aria-invalid={state.error === "denied" || undefined}
          aria-describedby={error ? "signin-error" : undefined}
        />
      </label>
      <PasswordField
        label={t("Password", "Пароль")}
        mode={mode}
        autoComplete="current-password"
        minLength={1}
        invalid={state.error === "denied"}
        focusSignal={state.n}
        action={
          <Link className="password-forgot" href="/account/forgot">
            {t("Forgot password?", "Забыли пароль?")}
          </Link>
        }
        key={"pw" + state.n}
      />
      <BusySubmit pending={t("Signing in…", "Входим…")}>{t("Sign in", "Войти")}</BusySubmit>
      <ErrorLine id="signin-error" text={error} />
    </form>
  );
}

export function SignUpForm({ mode, next }: { mode: Mode; next: string }) {
  const t = translator(mode);
  const [state, action] = useActionState(signUp, emptyAuth);
  const error = state.error ? messages(mode)[state.error] : null;
  const native = state.native || (mode === "ru" ? "ru" : "en");
  return (
    <form className="panel settings" action={action} key={state.n}>
      <input type="hidden" name="next" value={next} />
      <label>
        {t("Your name", "Ваше имя")}
        <input
          name="name"
          required
          maxLength={80}
          defaultValue={state.name}
          autoComplete="given-name"
          enterKeyHint="next"
          placeholder={t("What your partner will call you", "Так вас будет видеть партнёр")}
        />
      </label>
      <label>
        {t("Email", "Электронная почта")}
        <input
          type="email"
          name="email"
          required
          defaultValue={state.email}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          inputMode="email"
          enterKeyHint="next"
        />
      </label>
      <PasswordField
        label={t("Password", "Пароль")}
        mode={mode}
        autoComplete="new-password"
        newPassword
        invalid={state.error === "short" || state.error === "weak"}
      />
      <fieldset className="lang-choice">
        <legend>{t("Which language do you speak first?", "На каком языке вы говорите с детства?")}</legend>
        {(
          [
            ["en", "English", t("I speak English and can teach it.", "Я говорю по-английски и могу этому учить.")],
            ["ru", "Русский", t("I speak Russian and can teach it.", "Я говорю по-русски и могу этому учить.")],
          ] as const
        ).map(([value, name, hint]) => (
          <label key={value} className="lang-card">
            <input type="radio" name="native" value={value} required defaultChecked={native === value} />
            <strong>{name}</strong>
            <span>{hint}</span>
          </label>
        ))}
      </fieldset>
      <p className="hint" style={{ textAlign: "left" }}>
        {t(
          "Lingora teaches English and Russian to each other, so your partner should speak the other one. You choose together who teaches and who learns, and you can swap any time.",
          "Lingora учит английскому и русскому друг друга, поэтому ваш партнёр должен говорить на другом языке. Вы вместе выбираете, кто преподаёт, а кто учится, и можете меняться."
        )}
      </p>
      <label className="check">
        <input type="checkbox" name="consent" value="yes" required />
        {t(
          "I understand my notes and recordings stay private unless I share them.",
          "Я понимаю: заметки и записи остаются личными, пока я ими не поделюсь."
        )}
      </label>
      <BusySubmit pending={t("Creating your space…", "Создаём пространство…")}>{t("Create account", "Создать аккаунт")}</BusySubmit>
      <ErrorLine id="signup-error" text={error} />
    </form>
  );
}
