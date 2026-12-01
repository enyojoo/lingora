import Link from "next/link";
import { notFound } from "next/navigation";
import { journeyContext } from "../../../../../lib/db/server";
import { course, unitContent } from "../../../../../lib/course";
import { translator, toMode } from "../../../../../lib/demo";
import { Print } from "./print";
import { titled } from "../../../../../lib/locale-server";
export default async function Page({
  params,
}: {
  params: Promise<{ journey: string; unit: string }>;
}) {
  const { journey, unit } = await params;
  if (!/^review-0[1-6]$/.test(unit)) notFound();
  const ctx = await journeyContext(journey);
  if (!ctx) notFound();
  const [saved, profile] = await Promise.all([
    ctx.db
      .from("lesson_progress")
      .select("completed_at")
      .eq("journey_id", journey)
      .eq("unit_id", unit)
      .maybeSingle(),
    ctx.db.from("profiles").select("mode").eq("id", ctx.user.id).single(),
  ]);
  if (saved.error || profile.error) throw Error("Could not load certificate");
  if (!saved.data?.completed_at) notFound();
  const t = translator(toMode(profile.data.mode)),
    month = Number(unit.slice(-1)),
    [en, ru] = course.months[month - 1];
  return (
    <main className="reader">
      <Link className="screen-only" href={"/workspace/" + journey + "/" + unit}>
        ← {t("Monthly review", "Итоги месяца")}
      </Link>
      <article className="panel certificate">
        <p className="brand">Lingora</p>
        <h1>{t("Certificate of completion", "Сертификат о прохождении")}</h1>
        <p>
          {t("Monthly review", "Итоги месяца")} · {month}
        </p>
        <h2>{t(en, ru)}</h2>
        <p>{t(...(unitContent(unit, ctx.reversed)?.goal ?? course.milestones[month - 1]))}</p>
        <time dateTime={saved.data.completed_at}>
          {new Intl.DateTimeFormat(
            profile.data.mode === "en" ? "en-GB" : "ru-RU",
            { dateStyle: "long", timeZone: "UTC" }
          ).format(new Date(saved.data.completed_at))}
        </time>
      </article>
      <Print label={t("Print certificate", "Распечатать сертификат")} />
    </main>
  );
}

export const generateMetadata = () => titled("Certificate", "Сертификат");
