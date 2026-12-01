"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "../icons";
import { Avatar } from "./avatar";
import { chooseRole, setWorkspaceLanguage } from "./actions";
import { signOut } from "../account/actions";

function SignOutButton({ label, pending }: { label: string; pending: string }) {
  const status = useFormStatus();
  return (
    <button type="submit" className="menu-item" disabled={status.pending} aria-busy={status.pending}>
      <Icon name="signout" size={18} /> {status.pending ? pending : label}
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
  canSwap: boolean;
  labels: {
    account: string; language: string; settings: string; signOut: string;
    partner: string; yourPartner: string; invite: string; invited: string; manage: string; none: string; paired: string; waiting: string; online: string; know: string;
    iTeach: string; iLearn: string; role: string; teaching: string; learning: string;
    noRole: string; failed: string;
  };
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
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
        {partner?.online && <span className="online-dot" aria-label={labels.online} />}
      </button>
      {open && (
        <div className="menu-panel" role="group" aria-label={labels.account} aria-busy={pending}>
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
                {partner.online && <span className="online-dot" />}
              </span>
              <span>
                <b>{partner.name || labels.yourPartner}</b>
                <small>
                  {labels.paired}
                  {partner.online ? " · " + labels.online : ""}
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
                    aria-pressed={role === r}
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        setFailed(false);
                        try {
                          await chooseRole(r);
                          setOpen(false);
                          router.push("/workspace");
                          router.refresh();
                        } catch {
                          setFailed(true);
                        }
                      })
                    }
                  >
                    {r === "teach" ? labels.iTeach : labels.iLearn}
                  </button>
                ))}
              </div>
              {!role && <small className="menu-note">{labels.noRole}</small>}
              {failed && <small role="alert" className="menu-note">{labels.failed}</small>}
            </>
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
                aria-pressed={mode === l.id}
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    await setWorkspaceLanguage(l.id);
                    router.refresh();
                  })
                }
              >
                {l.label}
              </button>
            ))}
          </div>
          <Link className="menu-item" href="/workspace/profile" onClick={() => setOpen(false)}>
            <Icon name="settings" size={18} /> {labels.settings}
          </Link>
          {pending && (
            <p className="menu-note" role="status">
              {mode === "ru" ? "Секунду…" : "One moment…"}
            </p>
          )}
          <form action={signOut}>
            <SignOutButton label={labels.signOut} pending={mode === "ru" ? "Выходим…" : "Signing out…"} />
          </form>
        </div>
      )}
    </div>
  );
}
