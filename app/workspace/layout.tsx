import Link from "next/link";
import { account } from "../../lib/db/server";
import { translator, type Mode } from "../../lib/demo";
import { Appearance } from "./theme";
import { signOut } from "../account/actions";
export const dynamic = "force-dynamic";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { db, user } = await account();
  const [profile, journeys] = await Promise.all([
    db.from("profiles").select("mode,theme").eq("id", user.id).maybeSingle(),
    db.from("learning_journeys").select("id").limit(1),
  ]);
  const data = profile.data;
  const together = journeys.data?.[0]
    ? "/workspace/" + journeys.data[0].id + "/together"
    : "/workspace#together";
  const t = translator((data?.mode || "ru") as Mode);
  return (
    <>
      <Appearance mode={data?.mode || "ru"} theme={data?.theme || "auto"} />
      <header>
        <Link href="/workspace" className="brand">
          <i className="logo" />
          Lingora
        </Link>
        <nav>
          <Link href="/workspace">{t("My course", "Мой курс")}</Link>
          <Link href="/workspace#play">{t("Play", "Практика")}</Link>
          <Link href={together}>{t("Together", "Вместе")}</Link>
          <Link href="/workspace#profile">{t("Profile", "Профиль")}</Link>
        </nav>
        <form action={signOut}>
          <button>{t("Sign out", "Выйти")}</button>
        </form>
      </header>
      {children}
    </>
  );
}
