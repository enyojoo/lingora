import Link from "next/link";
import { notFound } from "next/navigation";
import { journeyContext } from "../../../../../../lib/db/server";
import { unitContent } from "../../../../../../lib/course";
import { toMode, translator } from "../../../../../../lib/demo";
import { getWorkspace } from "../../../../../../lib/workspace";
import { Icon } from "../../../../../icons";
import { DuelPlay } from "../../../../duel-play";
import { readDuel } from "../../../../duel-actions";

import { titled } from "../../../../../../lib/locale-server";
export default async function Page({ params }: { params: Promise<{ journey: string; session: string }> }) {
  const { journey, session } = await params;
  const ctx = await journeyContext(journey);
  if (!ctx) notFound();
  const [profile, workspace, initial, record] = await Promise.all([
    ctx.db.from("profiles").select("mode,display_name,preferred_address").eq("id", ctx.user.id).single(),
    getWorkspace(),
    readDuel(journey, session).catch(() => null),
    // The pair's best team streak so far (answer keys stay unreadable; only this one number is).
    ctx.db.from("word_duels").select("best_streak").eq("journey_id", journey).order("best_streak", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (profile.error || !initial) notFound();
  const unit = unitContent(initial.lesson, ctx.reversed);
  if (unit?.kind !== "lesson") notFound();
  const mode = toMode(profile.data.mode);
  const t = translator(mode);
  const me = (profile.data.preferred_address || profile.data.display_name || "").trim() || t("You", "Вы");
  const partner = workspace.state?.partner?.name || t("your partner", "партнёр");
  return (
    <main className="reader wide">
      <Link className="back" href={"/workspace/" + journey + "/games"}>
        <Icon name="back" size={18} /> {t("Games", "Игры")}
      </Link>
      <h1>{t("Word game for two", "Игра на двоих")}</h1>
      <DuelPlay
        journey={journey}
        initial={initial}
        mode={mode}
        lessonTitle={unit.title as [string, string]}
        names={{ me, partner }}
        bestEver={record.data?.best_streak ?? 0}
      />
    </main>
  );
}

export const generateMetadata = () => titled("Word game", "Игра слов");
