import Link from "next/link";
import { Suspense, type ComponentProps } from "react";
import { Bilingual } from "../bilingual-text";
import { getWorkspace, getWorkspaceProfile, signedPhotos } from "../../lib/workspace";
import { translator, toMode } from "../../lib/demo";
import { Appearance } from "./theme";
import { NavLinks, type NavItem } from "./nav";
import { ProfileMenu } from "./profile-menu";
import { PresencePing } from "./presence";
import { Icon } from "../icons";
import { NotificationBell } from "./notification-bell";
import { loadInbox } from "../../lib/inbox-server";
export const dynamic = "force-dynamic";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Everything the header needs is read at once. Keep the optional photo column separate for installations on older migrations.
  const [{ db, user, state, missing }, profile] = await Promise.all([getWorkspace(), getWorkspaceProfile()]);
  const [mine, inbox] = await Promise.all([
    db.from("profiles").select("avatar_path").eq("id", user.id).maybeSingle(),
    // The bell starts with what is already waiting, so it never pops in late.
    loadInbox(db),
  ]);
  const data = profile.data;
  const mode = toMode(data?.mode);
  const t = translator(mode);
  const role = state?.role ?? null;
  const base = state?.journey ? "/workspace/" + state.journey + "/" : null;
  const label = (en: string, ru: string) => (
    <Bilingual text={t(en, ru)} mode={mode} block />
  );
  const teaching = role === "teach";
  const items: NavItem[] = [
    {
      href: "/workspace",
      icon: <Icon name={teaching ? "teach" : "map"} size={22} />,
      label: teaching ? label("Teach", "Преподаю") : label("My course", "Мой курс"),
      current: "exact",
    },
    // Learners start from My course (the games are on that page), so there is no separate Play tab.
    ...(teaching
      ? [
          {
            href: base ? base + "homework" : "/workspace",
            icon: <Icon name="homework" size={22} />,
            label: label("Assignments", "Задания"),
            current: "/homework",
          },
        ]
      : []),
    {
      href: base ? base + "together" : "/workspace",
      icon: <Icon name="together" size={22} />,
      label: label("Together", "Вместе"),
      current: "/together",
    },
    {
      href: "/workspace/profile",
      icon: <Icon name="user" size={22} />,
      current: "/profile",
      label: label("Profile", "Профиль"),
      tabOnly: true,
    },
  ];
  const displayName = (data?.preferred_address || data?.display_name || "").trim();
  const initial = (displayName || "L").charAt(0).toUpperCase();
  if (missing)
    return (
      <main className="reader">
        <h1>Database update needed</h1>
        <p>
          Apply supabase/migrations/202612010013_pairing.sql to this Supabase project (SQL editor or
          supabase db push), then reload. See README.
        </p>
      </main>
    );
  const menu = {
    initial,
    name: displayName || "Lingora",
    mode,
    role,
    partner: state?.partner
      ? {
          name: state.partner.name || state.partner.email || t("Your partner", "Ваш партнёр"),
          online: Boolean(state.partner.online),
          language: state.partner.native === "ru" ? "Русский" : state.partner.native === "en" ? "English" : null,
        }
      : null,
    pendingEmail: state?.pending?.email ?? null,
    memoriesHref: base ? base + "memories" : null,
    canSwap: Boolean(state?.partner) && (state?.journeys.length ?? 0) > 0,
    labels: {
      account: t("Account menu", "Меню профиля"),
      language: t("Language", "Язык"),
      settings: t("Profile and settings", "Профиль и настройки"),
      signOut: t("Sign out", "Выйти"),
      partner: t("Partner", "Партнёр"),
      yourPartner: t("Your partner", "Ваш партнёр"),
      invite: t("Invite your partner", "Пригласить партнёра"),
      manage: t("Partner and roles", "Партнёр и роли"),
      none: t("No partner yet", "Партнёра пока нет"),
      paired: t("Paired", "В паре"),
      know: t("Know each other", "Узнаём друг друга"),
      memories: t("Memories", "Воспоминания"),
      online: t("online", "в сети"),
      offline: t("offline", "не в сети"),
      waiting: t("Invited, waiting for", "Приглашён(а), ждём"),
      invited: t("Invitation sent to", "Приглашение отправлено"),
      iTeach: t("I teach", "Я преподаю"),
      iLearn: t("I learn", "Я учусь"),
      role: t("My role right now", "Моя роль сейчас"),
      teaching: t("Teaching", "Преподаёт"),
      learning: t("Learning", "Учится"),
      noRole: t("No role chosen yet", "Роль ещё не выбрана"),
      failed: t("Could not change role.", "Не удалось сменить роль."),
                },
  };
  return (
    <>
      <Appearance mode={mode} theme={data?.theme || "auto"} role={role ?? "none"} />
      <PresencePing hasPartner={Boolean(state?.partner)} />
      <header>
        <Link href="/workspace" className="brand">
          <i className="logo" aria-hidden="true" />
          Lingora
        </Link>
        <NavLinks items={items} />
        <div className="header-end">
          <NotificationBell mode={mode} userId={user.id} initial={inbox} />
          <Suspense fallback={<ProfileMenu {...menu} photo={null} partner={menu.partner && { ...menu.partner, photo: null }} />}>
            <MenuWithPhotos menu={menu} db={db} mine={mine.data?.avatar_path ?? null} theirs={state?.partner?.avatar ?? null} />
          </Suspense>
        </div>
      </header>
      {/* One page width for every workspace page, the same as Home. */}
      <div className="workspace-pages">{children}</div>
      <NavLinks items={items} className="tabbar" />
    </>
  );
}

type MenuBase = Omit<ComponentProps<typeof ProfileMenu>, "photo" | "partner"> & {
  partner: Omit<NonNullable<ComponentProps<typeof ProfileMenu>["partner"]>, "photo"> | null;
};

/** Photo links are signed after the page is on screen, so the header never holds the page back. */
async function MenuWithPhotos({
  menu,
  db,
  mine,
  theirs,
}: {
  menu: MenuBase;
  db: Awaited<ReturnType<typeof getWorkspace>>["db"];
  mine: string | null;
  theirs: string | null;
}) {
  const photos = await signedPhotos(db, [mine, theirs]);
  return (
    <ProfileMenu
      {...menu}
      photo={mine ? (photos.get(mine) ?? null) : null}
      partner={menu.partner && { ...menu.partner, photo: theirs ? (photos.get(theirs) ?? null) : null }}
    />
  );
}
