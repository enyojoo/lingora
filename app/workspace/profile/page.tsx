import Link from "next/link";
import { getWorkspace, signedPhotos } from "../../../lib/workspace";
import { translator, toMode } from "../../../lib/demo";
import { Icon } from "../../icons";
import { ProfileEditor } from "./editor";
import { PhotoEditor } from "./photo";
import { AudioSettings } from "./audio";

import { titled } from "../../../lib/locale-server";
export default async function ProfilePage() {
  const { db, user, state } = await getWorkspace();
  const { data, error } = await db
    .from("profiles")
    .select(
      "display_name,preferred_address,mode,theme,preferred_minutes,learning_goal,study_schedule,favourite_food,interests"
    )
    .eq("id", user.id)
    .single();
  if (error || !data) throw Error("Could not load profile");
  // Separate read so a database without the presence migration still loads the page.
  const presence = await db.from("profiles").select("share_presence").eq("id", user.id).maybeSingle();
  // Also separate: the study-sharing column arrives with the teacher-view migration.
  const sharing = await db.from("profiles").select("share_progress").eq("id", user.id).maybeSingle();
  // Separate again: birthdays arrive with the partner-page migration.
  const birthday = await db.from("profiles").select("birth_month,birth_day,birth_year,share_birthday").eq("id", user.id).maybeSingle();
  const avatar = await db.from("profiles").select("avatar_path").eq("id", user.id).maybeSingle();
  const photos = await signedPhotos(db, [avatar.data?.avatar_path]);
  const photo = avatar.data?.avatar_path ? (photos.get(avatar.data.avatar_path) ?? null) : null;
  const mode = toMode(data.mode);
  const t = translator(mode);
  return (
    <main className="reader">
      <Link className="back" href="/workspace">
        <Icon name="back" size={18} /> {t("Home", "Главная")}
      </Link>
      <p className="kicker">{t("Account", "Аккаунт")}</p>
      <h1>{t("Your profile", "Ваш профиль")}</h1>
      <p className="intro">
        {t(
          "These details make your lessons feel personal. Everything is optional.",
          "Эти данные делают уроки личными. Всё необязательно."
        )}
      </p>
      {/* Hidden until the photo migration has been applied. */}
      {!avatar.error && <PhotoEditor mode={mode} photo={photo} initial={(data.preferred_address || data.display_name || user.email || "L").trim().charAt(0).toUpperCase()} />}
      <ProfileEditor
        mode={mode}
        email={user.email ?? ""}
        native={state?.native ?? null}
        nativeLocked={Boolean(state?.partner)}
        values={{
          display_name: data.display_name,
          preferred_address: data.preferred_address,
          mode: data.mode,
          theme: data.theme,
          preferred_minutes: data.preferred_minutes,
          learning_goal: data.learning_goal,
          study_schedule: data.study_schedule,
          favourite_food: data.favourite_food,
          interests: data.interests,
          share_presence: presence.data?.share_presence ?? true,
          share_progress: sharing.data?.share_progress ?? true,
          birth_month: birthday.data?.birth_month ?? null,
          birth_day: birthday.data?.birth_day ?? null,
          birth_year: birthday.data?.birth_year ?? null,
          share_birthday: birthday.data?.share_birthday ?? true,
          birthday_ready: !birthday.error,
        }}
      />
      <AudioSettings mode={mode} />
      <section className="panel">
        <h2>{t("Partner and roles", "Партнёр и роли")}</h2>
        <p>
          {state?.partner
            ? t("You are paired. See who teaches right now and swap roles.", "Вы в паре. Посмотрите, кто сейчас преподаёт, и поменяйтесь ролями.")
            : t("Invite your partner to start learning together.", "Пригласите партнёра, чтобы учиться вместе.")}
        </p>
        <Link className="btn" href="/workspace/partner">
          <Icon name="together" size={18} /> {t("Open partner page", "Открыть страницу партнёра")}
        </Link>
      </section>
      <section className="panel">
        <h2>{t("Password", "Пароль")}</h2>
        <p>{t("Choose a new password with an email link.", "Задайте новый пароль по ссылке из письма.")}</p>
        <Link className="btn" href="/account/forgot">
          <Icon name="lock" size={18} /> {t("Change password", "Сменить пароль")}
        </Link>
      </section>
    </main>
  );
}

export const generateMetadata = () => titled("Profile", "Профиль");
