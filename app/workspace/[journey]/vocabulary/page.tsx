import { toMode } from "../../../../lib/demo";
import { notFound } from "next/navigation";
import { journeyContext } from "../../../../lib/db/server";
import { course, unitContent } from "../../../../lib/course";
import { Vocabulary } from "../../vocabulary";
import { titled } from "../../../../lib/locale-server";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ journey: string }>;
  searchParams: Promise<{ lesson?: string }>;
}) {
  const { journey } = await params,
    ctx = await journeyContext(journey);
  if (!ctx || ctx.teacher) notFound();
  const { db, user } = ctx;
  const readWords = async () => {
    const full = await db
      .from("vocabulary_reviews")
      .select("lesson_id,term,due_at,streak")
      .eq("journey_id", journey)
      .order("due_at");
    // Until the adaptive review migration is applied, words simply start from step 0.
    if (full.error?.code === "42703") {
      const basic = await db
        .from("vocabulary_reviews")
        .select("lesson_id,term,due_at")
        .eq("journey_id", journey)
        .order("due_at");
      return { error: basic.error, data: (basic.data ?? []).map((w) => ({ ...w, streak: 0 })) };
    }
    return full;
  };
  const [profile, words] = await Promise.all([
    db
      .from("profiles")
      .select("mode,review_timezone")
      .eq("id", user.id)
      .single(),
    readWords(),
  ]);
  if (profile.error || words.error) throw Error("Could not open vocabulary");
  const catalogue = course.lessons.map((l) => {
    const id = ctx.reversed ? l.id.replace("ru-en-", "en-ru-") : l.id;
    const u = unitContent(id, ctx.reversed);
    if (u?.kind !== "lesson") throw Error("Invalid lesson");
    return { id, en: u.title[0], ru: u.title[1], words: u.material.words };
  });
  const lesson = (await searchParams).lesson;
  return (
    <Vocabulary
      journey={journey}
      timezone={profile.data.review_timezone}
      zones={Array.from(
        new Set([
          "UTC",
          profile.data.review_timezone,
          ...Intl.supportedValuesOf("timeZone"),
        ])
      )}
      mode={toMode(profile.data.mode)}
      target={ctx.reversed ? "ru" : "en"}
      catalogue={catalogue}
      saved={words.data ?? []}
      selected={catalogue.find((l) => l.id === lesson)?.id || catalogue[0].id}
    />
  );
}

export const generateMetadata = () => titled("Vocabulary", "Словарь");
