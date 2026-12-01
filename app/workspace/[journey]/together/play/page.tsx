import Link from "next/link";
import { notFound } from "next/navigation";
import { journeyContext } from "../../../../../lib/db/server";
import { activities, type Activity } from "../../../../../lib/discover";
import { translator, type Mode } from "../../../../../lib/demo";
import { SameDevice } from "../../../pass-play";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ journey: string }>;
  searchParams: Promise<{ activity?: string; card?: string }>;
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
  const mode = profile.data.mode as Mode;
  const t = translator(mode);
  return (
    <main className="reader">
      <Link href={"/workspace/" + journey + "/together"}>
        ← {t("Together", "Вместе")}
      </Link>
      <SameDevice
        key={activity + (query.card || "")}
        activity={activity as Activity}
        journey={journey}
        cardId={query.card}
        mode={mode}
      />
    </main>
  );
}
