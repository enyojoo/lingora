import type { Mode } from "./demo";
import { translator } from "./demo";

export function landingCopy(mode: Mode) {
  const t = translator(mode);
  return {
    kicker: t("Lingora", "Лингора"),
    title: t(
      "Learn a language.\nDiscover each other.",
      "Учите язык.\nУзнавайте друг друга."
    ),
    subtitle: t(
      "A private course for two.",
      "Личный курс для двоих."
    ),
    signIn: t("Sign in", "Войти"),
  };
}

export function accountCopy(mode: Mode) {
  const t = translator(mode);
  return {
    title: t("Sign in", "Войти"),
    email: "Email",
    password: t("Password", "Пароль"),
    submit: t("Sign in", "Войти"),
    forgot: t("Forgot password?", "Забыли пароль?"),
    sendLink: t("Send reset link", "Отправить ссылку"),
    configure: t(
      "Configure Supabase to enable private accounts.",
      "Для входа подключите Supabase."
    ),
    language: t("Interface language", "Язык интерфейса"),
    notices: {
      denied: t("Check your email address and password.", "Проверьте адрес и пароль."),
      sent: t(
        "If your account exists, check your email.",
        "Если аккаунт существует, проверьте почту."
      ),
      invalid: t("This link is invalid or expired.", "Ссылка недействительна или истекла."),
      reset: t(
        "Request a new password recovery link.",
        "Запросите новую ссылку для пароля."
      ),
    } as const,
  };
}

export function confirmCopy(mode: Mode, kind: "invite" | "recovery") {
  const t = translator(mode);
  if (kind === "invite") {
    return {
      title: t("Accept your invitation.", "Примите приглашение."),
      titleEm: t("Private Lingora space.", "Личное пространство Lingora."),
      password: t("New password", "Новый пароль"),
      hint: t("Use at least 10 characters.", "Не менее 10 символов."),
      submit: t("Set password", "Сохранить пароль"),
    };
  }
  return {
    title: t("Reset your password.", "Новый пароль."),
    titleEm: t("Choose a new password.", "Задайте новый пароль."),
    password: t("New password", "Новый пароль"),
    hint: t("Use at least 10 characters.", "Не менее 10 символов."),
    submit: t("Set password", "Сохранить пароль"),
  };
}