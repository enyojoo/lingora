"use client";
import { startTransition, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "../icons";
import { Avatar } from "./avatar";
import { chooseRole, setWorkspaceLanguage } from "./actions";
import { signOut } from "../account/actions";
import { Swap } from "../swap-label";
import { useInstant } from "./instant";

function SignOutButton({ label, pending }: { label: string; pending: string }) {
  const status = useFormStatus();
  return (
    <button type="submit" className="menu-item" disabled={status.pending} aria-busy={status.pending}>
      <Icon name="signout" size={18} /> <Swap on={status.pending} idle={label} active={pending} />
    </button>
  );
}

const langs = [
  { id: "ru", label: "RU" },
  { id: "en", label: "EN" },
] as const;

export function ProfileMenu({
  initial,
  photo,
  name,
  mode,
  role,
  partner,
  pendingEmail,
  memoriesHref,
  canSwap,
  labels,
}: {
  initial: string;
  photo: string | null;
  name: string;
  mode: string;
  role: "teach" | "learn" | null;
  partner: { name: string | null; language: string | null; online: boolean; photo: string | null } | null;
  pendingEmail: string | null;
  memoriesHref: string | null;
  canSwap: boolean;
  labels: {
    account: string; language: string; settings: string; signOut: string;
    partner: string; yourPartner: string; invite: string; invited: string; manage: string; none: string; paired: string; waiting: string; online: string; offline: string; know: string; memories: string;
    iTeach: string; iLearn: string; role: string; teaching: string; learning: string;
    noRole: string; failed: string;
  };
}) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const shownRole = useInstant(role);
  const shownMode = useInstant(mode);
  const root = useRef<HTMLDivElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const partnerRole = role === "teach" ? labels.learning : role === "learn" ? labels.teaching : null;
  return (
    <div className="profile-menu" ref={root}>
      <button
        type="button"
        className="avatar-btn"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={labels.account}
        onClick={() => setOpen((v) => !v)}
      >
        <Avatar src={photo} initial={initial} />
        {partner && <span className={"online-dot" + (partner.online ? "" : " off")} role="img" aria-label={partner.online ? labels.online : labels.offline} />}
      </button>
      {open && (
        <div className="menu-panel" role="group" aria-label={labels.account}>
          <div className="menu-head">
            <Avatar src={photo} initial={initial} />
            <strong>{name}</strong>
          </div>

          <p className="menu-label">
            <Icon name="together" size={16} /> {labels.partner}
          </p>
          {partner ? (
            <Link className="partner-card" href="/workspace/partner" onClick={() => setOpen(false)}>
              <span className="avatar-wrap">
                <Avatar src={partner.photo} initial={(partner.name || labels.yourPartner).charAt(0).toUpperCase()} size={34} />
                <span className={"online-dot" + (partner.online ? "" : " off")} role="img" aria-label={partner.online ? labels.online : labels.offline} />
              </span>
              <span>
                <b>{partner.name || labels.yourPartner}</b>
                <small>
                  {labels.paired}
                  {partner.language ? " · " + partner.language : ""}
                  {partnerRole ? " · " + partnerRole : ""}
                </small>
              </span>
            </Link>
          ) : (
            <>
            <small className="menu-note">{labels.none}</small>
            <Link className="menu-item" href="/workspace/partner" onClick={() => setOpen(false)}>
              <Icon name="plus" size={18} />
              <span className="menu-two">
                {labels.invite}
                {pendingEmail && (
                  <small>
                    {labels.waiting} {pendingEmail}
                  </small>
                )}
              </span>
            </Link>
            </>
          )}
          {canSwap && (
            <>
              <p className="menu-label">
                <Icon name="teach" size={16} /> {labels.role}
              </p>
              <div className="seg two" role="group" aria-label={labels.role}>
                {(["teach", "learn"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={shownRole.value === r}
                    onClick={async () => {
                      if (shownRole.value === r) return;
                      // Shown and applied at once; saved in the background.
                      setFailed(false);
                      shownRole.choose(r);
                      setOpen(false);
                      try {
                        await chooseRole(r);
                        router.push("/workspace");
                        startTransition(() => router.refresh());
                      } catch {
                        shownRole.revert();
                        setFailed(true);
                        setOpen(true);
                      }
                    }}
                  >
                    {r === "teach" ? labels.iTeach : labels.iLearn}
                  </button>
                ))}
              </div>
              {!shownRole.value && <small className="menu-note">{labels.noRole}</small>}
              {failed && <small role="alert" className="menu-note">{labels.failed}</small>}
            </>
          )}

          {memoriesHref && (
            <Link className="menu-item" href={memoriesHref} onClick={() => setOpen(false)}>
              <Icon name="camera" size={18} /> {labels.memories}
            </Link>
          )}
          <Link className="menu-item" href="/workspace/insights" onClick={() => setOpen(false)}>
            <Icon name="heart" size={18} /> {labels.know}
          </Link>
          <p className="menu-label">
            <Icon name="languages" size={16} /> {labels.language}
          </p>
          <div className="seg two" role="group" aria-label={labels.language}>
            {langs.map((l) => (
              <button
                key={l.id}
                type="button"
                aria-pressed={shownMode.value === l.id}
                onClick={async () => {
                  if (shownMode.value === l.id) return;
                  shownMode.choose(l.id);
                  try {
                    await setWorkspaceLanguage(l.id);
                    startTransition(() => router.refresh());
                  } catch {
                    shownMode.revert();
                  }
                }}
              >
                {l.label}
              </button>
            ))}
          </div>
          <Link className="menu-item" href="/workspace/profile" onClick={() => setOpen(false)}>
            <Icon name="settings" size={18} /> {labels.settings}
          </Link>
          <form action={signOut}>
            <SignOutButton label={labels.signOut} pending={mode === "ru" ? "Выходим…" : "Signing out…"} />
          </form>
        </div>
      )}
    </div>
  );
}
