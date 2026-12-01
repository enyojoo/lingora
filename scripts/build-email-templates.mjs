import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inviteHref, recoveryHref, renderEmail } from "./email-brand.mjs";

const dir = join(dirname(fileURLToPath(import.meta.url)), "../supabase/templates");

const invite = renderEmail({
  preheader: "Приглашение в Lingora / Your Lingora invitation",
  kicker: "Личное пространство · Private space",
  titleRu: "Вас пригласили в Lingora",
  titleEn: "You have been invited to Lingora",
  bodyRu:
    "Партнёр приглашает вас в общее пространство Lingora. Нажмите кнопку, задайте пароль (не менее 10 символов) и присоединяйтесь. Вместе вы выберете, кто преподаёт, а кто учится.",
  bodyEn:
    "Your partner invited you to a shared Lingora space. Use the button to set a password (10+ characters) and join. Together you choose who teaches and who learns.",
  buttonRu: "Принять приглашение",
  buttonEn: "Accept invitation",
  href: inviteHref,
  footnoteRu:
    "Если кнопка не работает, скопируйте ссылку в браузер. Ссылка действует ограниченное время.",
  footnoteEn: "If the button does not work, copy this link into your browser. The link expires.",
});

const recovery = renderEmail({
  preheader: "Восстановление пароля Lingora / Reset your Lingora password",
  kicker: "Безопасность · Security",
  titleRu: "Новый пароль",
  titleEn: "Reset your password",
  bodyRu:
    "Вы запросили сброс пароля. Откройте ссылку, чтобы задать новый пароль. Если вы не запрашивали письмо, просто проигнорируйте его.",
  bodyEn:
    "You asked to reset your Lingora password. Open the link to choose a new password. If you did not request this, you can ignore this email.",
  buttonRu: "Задать пароль",
  buttonEn: "Set password",
  href: recoveryHref,
  footnoteRu:
    "Если кнопка не работает, скопируйте ссылку в браузер.",
  footnoteEn: "If the button does not work, copy this link into your browser.",
  noteRu: "Ссылка действует недолго и работает один раз. Мы никогда не просим пароль по почте.",
  noteEn: "The link expires soon and works once. We never ask for your password by email.",
});

const confirmation = renderEmail({
  preheader: "Подтвердите почту Lingora / Confirm your Lingora email",
  kicker: "Новый аккаунт · New account",
  titleRu: "Подтвердите почту",
  titleEn: "Confirm your email",
  bodyRu:
    "Спасибо, что создали пространство Lingora. Нажмите кнопку, чтобы подтвердить адрес и начать - пригласить партнёра можно сразу после входа.",
  bodyEn:
    "Thanks for creating your Lingora space. Use the button to confirm your address and get started. You can invite your partner as soon as you are in.",
  buttonRu: "Подтвердить почту",
  buttonEn: "Confirm email",
  href: inviteHref,
  footnoteRu: "Если кнопка не работает, скопируйте ссылку в браузер. Если вы не создавали аккаунт, просто проигнорируйте письмо.",
  footnoteEn: "If the button does not work, copy this link into your browser. If you did not create an account, ignore this email.",
  steps: [
    ["Подтвердите почту", "Confirm your email"],
    ["Пригласите партнёра", "Invite your partner with a private link"],
    ["Решите вместе, кто преподаёт", "Decide together who teaches and who learns"],
  ],
});

writeFileSync(join(dir, "confirmation.html"), confirmation, "utf8");
writeFileSync(join(dir, "invite.html"), invite, "utf8");
writeFileSync(join(dir, "recovery.html"), recovery, "utf8");
console.log("Wrote supabase/templates/confirmation.html, invite.html and recovery.html");