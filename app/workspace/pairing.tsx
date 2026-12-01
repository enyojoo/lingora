"use client";
import { startTransition, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { translator, type Mode } from "../../lib/demo";
import { Icon } from "../icons";
import { cancelInvite, chooseRole, invitePartner, removePartner, setNativeLanguage } from "./actions";
import { Swap } from "../swap-label";
import { useInstant } from "./instant";

export function NativeChooser({ mode }: { mode: Mode }) {
  const t = translator(mode);
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<"en" | "ru" | null>(null);
  return (
    <section className="panel">
      <h2>{t("Which language do you speak first?", "На каком языке вы говорите с детства?")}</h2>
      <p>
        {t(
          "Lingora pairs an English speaker with a Russian speaker. This decides who can teach what.",
          "Lingora соединяет говорящего по-английски и говорящего по-русски. От этого зависит, кто чему может учить."
        )}
      </p>
      <div className="row">
        {(["en", "ru"] as const).map((lang) => (
          <button
            key={lang}
            className={picked === lang ? "primary" : picked ? "" : "primary"}
            aria-pressed={picked === lang}
            onClick={async () => {
              if (picked === lang) return;
              // Marked at once; saved in the background.
              setFailed(false);
              setPicked(lang);
              try {
                await setNativeLanguage(lang);
                startTransition(() => router.refresh());
              } catch {
                setPicked(null);
                setFailed(true);
              }
            }}
          >
            {lang === "en" ? "English" : "Русский"}
          </button>
        ))}
      </div>
      {failed && <p role="alert">{t("Could not save. Try again.", "Не удалось сохранить. Попробуйте ещё раз.")}</p>}
    </section>
  );
}

export function PartnerInvite({
  mode,
  pending: pendingInvite,
}: {
  mode: Mode;
  pending: { email: string; expires_at: string } | null;
}) {
  const t = translator(mode);
  const router = useRouter();
  const [busy, start] = useTransition();
  const [link, setLink] = useState("");
  const [email, setEmail] = useState(pendingInvite?.email ?? "");
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  function create() {
    start(async () => {
      setMessage("");
      try {
        const result = await invitePartner(email);
        setLink(result.link);
        router.refresh();
      } catch (error) {
        setMessage(
          /invalid email/.test(String(error))
            ? t("That email address does not look right (or it is your own).", "Адрес почты введён неверно (или это ваш адрес).")
            : t("Could not create the invitation.", "Не удалось создать приглашение.")
        );
      }
    });
  }
  return (
    <section className="panel invite-box" id="partner">
      <div>
        <p className="kicker">
          <Icon name="together" size={14} /> {t("Your partner", "Ваш партнёр")}
        </p>
        <h2>{t("Invite your partner", "Пригласите партнёра")}</h2>
        <p>
          {t(
            "Enter their email. You get a private link that works only for that address and expires in 7 days. Once they join you choose together who teaches and who learns.",
            "Введите адрес их почты. Вы получите личную ссылку: она работает только для этого адреса и действует 7 дней. Когда партнёр присоединится, вы вместе выберете, кто преподаёт, а кто учится."
          )}
        </p>
      </div>
      <form
        className="settings"
        onSubmit={(e) => {
          e.preventDefault();
          create();
        }}
      >
        <label>
          {t("Partner’s email", "Почта партнёра")}
          <input
            type="email"
            required
            value={email}
            autoComplete="off"
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <div className="row">
          <button className="primary" disabled={busy} aria-busy={busy}>
            {busy
              ? t("Working…", "Секунду…")
              : pendingInvite || link
                ? t("Create a new link", "Создать новую ссылку")
                : t("Create invitation link", "Создать ссылку-приглашение")}
          </button>
          {pendingInvite && !link && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                start(async () => {
                  await cancelInvite();
                  setEmail("");
                  router.refresh();
                })
              }
            >
              {t("Cancel invitation", "Отменить приглашение")}
            </button>
          )}
        </div>
      </form>
      {pendingInvite && !link && (
        <p role="status" className="feedback good">
          {t("Waiting for", "Ждём")} {pendingInvite.email} ·{" "}
          {t("expires", "действует до")}{" "}
          {new Date(pendingInvite.expires_at).toLocaleDateString(mode === "en" ? "en-GB" : "ru-RU")}
        </p>
      )}
      {link && (
        <div>
          <p>
            {t(
              "Send this link to your partner privately. It is shown only now.",
              "Отправьте эту ссылку партнёру лично. Она показывается только сейчас."
            )}
          </p>
          <div className="invite-link">
            <input readOnly value={link} aria-label={t("Invitation link", "Ссылка-приглашение")} onFocus={(e) => e.currentTarget.select()} />
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link);
                  setCopied(true);
                } catch {
                  setCopied(false);
                }
              }}
            >
              <Swap on={copied} idle={t("Copy", "Копировать")} active={t("Copied", "Скопировано")} />
            </button>
          </div>
        </div>
      )}
      {message && <p role="alert" className="feedback try">{message}</p>}
    </section>
  );
}

export function RoleChooser({
  mode,
  partnerName,
  current = null,
}: {
  mode: Mode;
  partnerName: string | null;
  current?: "teach" | "learn" | null;
}) {
  const t = translator(mode);
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const shown = useInstant(current ?? null);
  const pick = async (role: "teach" | "learn") => {
    if (shown.value === role) return;
    setFailed(false);
    shown.choose(role);
    try {
      await chooseRole(role);
    } catch {
      shown.revert();
      setFailed(true);
      return;
    }
    startTransition(() => router.refresh());
  };
  return (
    <section className="panel" aria-labelledby="choose-role">
      <p className="kicker">{partnerName || t("Your partner", "Ваш партнёр")} · {t("paired", "в паре")}</p>
      <h2 id="choose-role">{shown.value ? t("Your role right now", "Ваша роль сейчас") : t("Who teaches right now?", "Кто сейчас преподаёт?")}</h2>
      <p>
        {t(
          "One of you teaches, the other learns. Pick your role and your partner automatically gets the other one. You can swap any time from the profile menu, and each direction keeps its own progress.",
          "Один преподаёт, другой учится. Выберите свою роль - партнёру автоматически достанется другая. Меняться можно в любой момент в меню профиля, а прогресс каждого направления сохраняется отдельно."
        )}
      </p>
      <div className="choose-role">
        <button className="role-card" aria-pressed={shown.value === "teach"} onClick={() => void pick("teach")}>
          <Icon name="teach" size={28} />
          <strong>{t("I’ll teach", "Я преподаю")}</strong>
          <span>{t("Guide lessons, set tasks, give feedback.", "Веду уроки, даю задания, комментирую.")}</span>
        </button>
        <button className="role-card" aria-pressed={shown.value === "learn"} onClick={() => void pick("learn")}>
          <Icon name="book" size={28} />
          <strong>{t("I’ll learn", "Я учусь")}</strong>
          <span>{t("Follow the course, practise, save my progress.", "Прохожу курс, практикуюсь, сохраняю прогресс.")}</span>
        </button>
      </div>
      {failed && <p role="alert" className="feedback try">{t("Could not set the role.", "Не удалось выбрать роль.")}</p>}
    </section>
  );
}

export function RemovePartner({
  mode,
  summary,
}: {
  mode: Mode;
  summary: { progress: number; notes: number; memories: number; assignments: number };
}) {
  const t = translator(mode);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, start] = useTransition();
  const [message, setMessage] = useState("");
  const hasData = summary.progress + summary.notes + summary.memories + summary.assignments > 0;
  return (
    <section className="panel danger-zone" aria-labelledby="end-pairing">
      <h2 id="end-pairing">{t("End this pairing", "Завершить пару")}</h2>
      <p>
        {t(
          "Remove your partner if they joined by mistake or you want to start over. They lose access to this workspace and you can invite someone else.",
          "Удалите партнёра, если он присоединился по ошибке или вы хотите начать заново. Он потеряет доступ к этому пространству, а вы сможете пригласить другого человека."
        )}
      </p>
      {!open ? (
        <button onClick={() => setOpen(true)}>
          <Icon name="signout" size={18} /> {t("Remove partner…", "Удалить партнёра…")}
        </button>
      ) : (
        <div className="confirm-box" role="alertdialog" aria-labelledby="confirm-title">
          <strong id="confirm-title">{t("This cannot be undone.", "Это нельзя отменить.")}</strong>
          <p>
            {hasData
              ? t(
                  "Both learning directions and everything in them will be deleted for both of you:",
                  "Оба направления обучения и всё, что в них есть, будут удалены у вас обоих:"
                )
              : t(
                  "Nothing has been saved in this pairing yet, so nothing is lost except the pairing itself.",
                  "В этой паре пока ничего не сохранено, так что кроме самой пары ничего не потеряется."
                )}
          </p>
          {hasData && (
            <ul className="steps-list">
              {summary.progress > 0 && <li>{summary.progress} {t("lesson progress records", "записей о прогрессе в уроках")}</li>}
              {summary.assignments > 0 && <li>{summary.assignments} {t("assignments and answers", "заданий и ответов")}</li>}
              {summary.memories > 0 && <li>{summary.memories} {t("memories, including photos and recordings", "воспоминаний, включая фото и записи")}</li>}
              {summary.notes > 0 && <li>{summary.notes} {t("private notes (yours and theirs)", "личных заметок (ваших и партнёра)")}</li>}
            </ul>
          )}
          <label>
            {t("Type REMOVE to confirm", "Введите REMOVE для подтверждения")}
            <input className="text-input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </label>
          <div className="row">
            <button
              className="primary danger"
              disabled={busy || typed.trim() !== "REMOVE"}
              onClick={() =>
                start(async () => {
                  setMessage("");
                  try {
                    const result = await removePartner(typed);
                    if (!result.cleaned)
                      setMessage(t("Removed. Some stored files could not be cleaned up automatically.", "Готово. Часть файлов не удалось очистить автоматически."));
                    router.refresh();
                  } catch {
                    setMessage(t("Could not remove the partner.", "Не удалось удалить партнёра."));
                  }
                })
              }
             aria-busy={busy}>
              {t("Yes, remove partner", "Да, удалить партнёра")}
            </button>
            <button disabled={busy} onClick={() => { setOpen(false); setTyped(""); }}>
              {t("Keep partner", "Оставить партнёра")}
            </button>
          </div>
          {message && <p role="status" className="feedback try">{message}</p>}
        </div>
      )}
    </section>
  );
}
