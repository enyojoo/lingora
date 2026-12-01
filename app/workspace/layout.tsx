import Link from "next/link";
import { Bilingual } from "../bilingual-text";
import { getWorkspace, signedPhotos } from "../../lib/workspace";
import { translator, toMode } from "../../lib/demo";
import { Appearance } from "./theme";
import { NavLinks, type NavItem } from "./nav";
import { ProfileMenu } from "./profile-menu";
import { PresencePing } from "./presence";
import { Icon } from "../icons";
export const dynamic = "force-dynamic";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { db, user, state, missing } = await getWorkspace();
  const profile = await db
    .from("profiles")
    .select("mode,theme,display_name,preferred_address")
    .eq("id", user.id)
    .maybeSingle();
  const data = profile.data;
  // Separate read so a database without the photo migration still loads.
  const mine = await db.from("profiles").select("avatar_path").eq("id", user.id).maybeSingle();
  const photos = await signedPhotos(db, [mine.data?.avatar_path, state?.partner?.avatar]);
  const myPhoto = mine.data?.avatar_path ? (photos.get(mine.data.avatar_path) ?? null) : null;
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
    teaching
      ? {
          href: base ? base + "homework" : "/workspace",
          icon: <Icon name="homework" size={22} />,
          label: label("Assignments", "Задания"),
          current: "/homework",
        }
      : { href: "/workspace#play", icon: <Icon name="play" size={22} />, label: label("Play", "Практика") },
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
          <ProfileMenu
            initial={initial}
            photo={myPhoto}
            name={displayName || "Lingora"}
            mode={mode}
            role={role}
            partner={
              state?.partner
                ? {
                    name: state.partner.name || state.partner.email || t("Your partner", "Ваш партнёр"),
                    online: Boolean(state.partner.online),
                    photo: state.partner.avatar ? (photos.get(state.partner.avatar) ?? null) : null,
                    language: state.partner.native === "ru" ? "Русский" : state.partner.native === "en" ? "English" : null,
                  }
                : null
            }
            pendingEmail={state?.pending?.email ?? null}
            canSwap={Boolean(state?.partner) && (state?.journeys.length ?? 0) > 0}
            labels={{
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
              online: t("online", "в сети"),
              waiting: t("Invited, waiting for", "Приглашён(а), ждём"),
              invited: t("Invitation sent to", "Приглашение отправлено"),
              iTeach: t("I teach", "Я преподаю"),
              iLearn: t("I learn", "Я учусь"),
              role: t("My role right now", "Моя роль сейчас"),
              teaching: t("Teaching", "Преподаёт"),
              learning: t("Learning", "Учится"),
              noRole: t("No role chosen yet", "Роль ещё не выбрана"),
              failed: t("Could not change role.", "Не удалось сменить роль."),
            }}
          />
        </div>
      </header>
      {children}
      <NavLinks items={items} className="tabbar" />
    </>
  );
}
