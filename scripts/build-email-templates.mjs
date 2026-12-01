import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inviteHref, recoveryHref, renderEmail } from "./email-brand.mjs";

const dir = join(dirname(fileURLToPath(import.meta.url)), "../supabase/templates");

const invite = renderEmail({
  preheader: "Приглашение в Lingora / Your Lingora invitation",
  kicker: "Личное пространство · Private space",
  titleRu: "Примите приглашение",
  titleEn: "Accept your invitation",
  bodyRu:
    "Вам открыли доступ к учебному пространству Lingora. Нажмите кнопку, задайте пароль (не менее 10 символов) и продолжите настройку курса вместе с партнёром.",
  bodyEn:
    "You have been invited to a private Lingora learning space. Use the button below to set your password and join your partner.",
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
});

writeFileSync(join(dir, "invite.html"), invite, "utf8");
writeFileSync(join(dir, "recovery.html"), recovery, "utf8");
console.log("Wrote supabase/templates/invite.html and recovery.html");