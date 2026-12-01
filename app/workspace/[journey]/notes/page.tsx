import Link from "next/link";
import { EmptyArt } from "../../../art";
import { notFound } from "next/navigation";
import { journeyContext } from "../../../../lib/db/server";
import { translator, toMode } from "../../../../lib/demo";
import { unitContent } from "../../../../lib/course";
import { titled } from "../../../../lib/locale-server";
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
  const t = translator(toMode(profile.data.mode));
  return (
    <main className="reader">
      <Link className="back" href="/workspace">← {t("Course map", "Карта курса")}</Link>
      <h1>{t("My private notes", "Мои личные заметки")}</h1>
      {!notes.data.length && (
        <div className="empty">
          <EmptyArt kind="tasks" />
          <p>
            {t(
              "You can save a private note in any lesson or monthly review. Only you can read them.",
              "Личную заметку можно сохранить в любом уроке или в итогах месяца. Прочитать её можете только вы."
            )}
          </p>
          <Link className="btn primary" href="/workspace">
            {t("Open my course", "Открыть мой курс")}
          </Link>
        </div>
      )}
      {notes.data.map((note) => {
        const unit = unitContent(note.unit_id, ctx.reversed);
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

export const generateMetadata = () => titled("Private notes", "Личные заметки");
