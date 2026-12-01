import Link from "next/link";
import { notFound } from "next/navigation";
import { journeyContext } from "../../../../../lib/db/server";
import { translator, toMode } from "../../../../../lib/demo";
import { visibleSession, type TogetherView } from "../../../../../lib/session-view";
import { LivePlay } from "../../../live-play";
import { titled } from "../../../../../lib/locale-server";
export default async function Page({
  params,
}: {
  params: Promise<{ journey: string; session: string }>;
}) {
  const { journey, session } = await params;
  const ctx = await journeyContext(journey);
  if (!ctx) notFound();
  const [profile, state] = await Promise.all([
    ctx.db.from("profiles").select("mode").eq("id", ctx.user.id).single(),
    ctx.db.rpc("together_view", { session }),
  ]);
  if (profile.error || state.error || !state.data) notFound();
  const t = translator(toMode(profile.data.mode));
  return (
    <main className="reader">
      <Link href={"/workspace/" + journey + "/together"}>
        ← {t("Together", "Вместе")}
      </Link>
      <h1>{t("Two devices", "Два устройства")}</h1>
      <LivePlay
        journey={journey}
        userId={ctx.user.id}
        initial={visibleSession(state.data as TogetherView)}
        mode={toMode(profile.data.mode)}
      />
    </main>
  );
}

export const generateMetadata = () => titled("Together", "Вместе");
