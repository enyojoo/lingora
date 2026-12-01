import Link from "next/link";
import { notFound } from "next/navigation";
import { journeyContext } from "../../../../lib/db/server";
import { translator, type Mode } from "../../../../lib/demo";
import { unitContent } from "../../../../lib/course";
export default async function Notes({
  params,
}: {
  params: Promise<{ journey: string }>;
}) {
  const { journey } = await params,
    ctx = await journeyContext(journey);
  if (!ctx) notFound();
  const [profile, notes] = await Promise.all([
    ctx.db.from("profiles").select("mode").eq("id", ctx.user.id).single(),
    ctx.db
      .from("private_notes")
      .select("unit_id,body")
      .eq("journey_id", journey)
      .eq("owner_id", ctx.user.id)
      .order("unit_id"),
  ]);
  if (profile.error || notes.error) throw Error("Could not load notes");
  const t = translator(profile.data.mode as Mode);
  return (
    <main className="reader">
      <Link href="/workspace">← {t("Course map", "Карта курса")}</Link>
      <h1>{t("My private notes", "Мои личные заметки")}</h1>
      {!notes.data.length && (
        <p>
          {t(
            "You can save a private note in any lesson or monthly review.",
            "Личную заметку можно сохранить в любом уроке или в итогах месяца."
          )}
        </p>
      )}
      {notes.data.map((note) => {
        const unit = unitContent(note.unit_id);
        if (!unit) return null;
        return (
          <article className="panel" key={note.unit_id}>
            <h2>{t(...unit.title)}</h2>
            <p className="preserve">{note.body}</p>
            <Link href={"/workspace/" + journey + "/" + note.unit_id + "#note"}>
              {t("Open note", "Открыть заметку")} →
            </Link>
          </article>
        );
      })}
    </main>
  );
}
