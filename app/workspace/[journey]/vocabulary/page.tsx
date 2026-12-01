import { notFound } from "next/navigation";
import { journeyContext } from "../../../../lib/db/server";
import { course, unitContent } from "../../../../lib/course";
import { Vocabulary } from "../../vocabulary";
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
  const [profile, words] = await Promise.all([
    db
      .from("profiles")
      .select("mode,review_timezone")
      .eq("id", user.id)
      .single(),
    db
      .from("vocabulary_reviews")
      .select("lesson_id,term,due_at")
      .eq("journey_id", journey)
      .order("due_at"),
  ]);
  if (profile.error || words.error) throw Error("Could not open vocabulary");
  const catalogue = course.lessons.map((l) => {
    const u = unitContent(l.id);
    if (u?.kind !== "lesson") throw Error("Invalid lesson");
    return { id: l.id, en: l.title, ru: l.ru, words: u.material.words };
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
      mode={profile.data.mode}
      catalogue={catalogue}
      saved={words.data}
      selected={catalogue.find((l) => l.id === lesson)?.id || catalogue[0].id}
    />
  );
}
