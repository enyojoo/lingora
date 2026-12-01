import Link from "next/link";
import { notFound } from "next/navigation";
import { journeyContext } from "../../../../../lib/db/server";
import { activities, type Activity } from "../../../../../lib/discover";
import { translator, toMode } from "../../../../../lib/demo";
import { SameDevice } from "../../../pass-play";
import { lessonDeckFor } from "../../../../../lib/lesson-deck";
import { titled } from "../../../../../lib/locale-server";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ journey: string }>;
  searchParams: Promise<{ activity?: string; card?: string; lesson?: string }>;
}) {
  const { journey } = await params;
  const query = await searchParams;
  const ctx = await journeyContext(journey);
  if (!ctx) notFound();
  const activity = activities.find(([id]) => id === query.activity)?.[0];
  if (!activity) notFound();
  const profile = await ctx.db
    .from("profiles")
    .select("mode")
    .eq("id", ctx.user.id)
    .single();
  if (profile.error) throw Error("Could not open this round");
  const mode = toMode(profile.data.mode);
  const t = translator(mode);
  // Conversation cards that suit a lesson: the same set every time this link is opened today.
  const deck =
    query.lesson && activity === "discover"
      ? lessonDeckFor(query.lesson, ctx.reversed, query.lesson + ":" + new Date().toISOString().slice(0, 10))?.ids
      : undefined;
  return (
    <main className="reader">
      <Link href={"/workspace/" + journey + "/together"}>
        ← {t("Together", "Вместе")}
      </Link>
      <SameDevice
        key={activity + (query.card || "") + (query.lesson || "")}
        activity={activity as Activity}
        journey={journey}
        cardId={query.card}
        deck={deck}
        mode={mode}
      />
    </main>
  );
}

export const generateMetadata = () => titled("Together", "Вместе");
