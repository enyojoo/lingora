import Link from "next/link";
import { notFound } from "next/navigation";
import { journeyContext } from "../../../../lib/db/server";
import { course, unitContent } from "../../../../lib/course";
import { toMode, translator } from "../../../../lib/demo";
import { getWorkspace } from "../../../../lib/workspace";
import { Icon } from "../../../icons";
import { GameArena, type GameId } from "../../games/arena";

const gameIds: GameId[] = ["dash", "find", "listen", "build", "scramble"];

export default async function GamesPage({
  params,
  searchParams,
}: {
  params: Promise<{ journey: string }>;
  searchParams: Promise<{ lesson?: string; game?: string }>;
}) {
  const { journey } = await params;
  const ctx = await journeyContext(journey);
  if (!ctx) notFound();
  const { lesson: wantedLesson, game: wantedGame } = await searchParams;
  const rev = ctx.reversed;
  const idFor = (id: string) => (rev ? id.replace("ru-en-", "en-ru-") : id);
  const catalogue = course.lessons.map((l) => {
    const u = unitContent(idFor(l.id), rev);
    if (u?.kind !== "lesson") throw Error("Invalid lesson");
    return { id: idFor(l.id), en: u.title[0], ru: u.title[1], month: l.month };
  });
  const current = catalogue.find((l) => l.id === wantedLesson) ?? catalogue[0];
  const unit = unitContent(current.id, rev);
  if (unit?.kind !== "lesson") notFound();
  // Words from the same month supply believable wrong answers.
  const pool = catalogue
    .filter((l) => l.month === current.month && l.id !== current.id)
    .flatMap((l) => {
      const u = unitContent(l.id, rev);
      return u?.kind === "lesson" ? u.material.words : [];
    });
  const [profile, workspace] = await Promise.all([
    ctx.db.from("profiles").select("mode,display_name,preferred_address").eq("id", ctx.user.id).single(),
    getWorkspace(),
  ]);
  const mode = toMode(profile.data?.mode);
  const t = translator(mode);
  const me = (profile.data?.preferred_address || profile.data?.display_name || "").trim() || t("You", "Вы");
  const partner = workspace.state?.partner?.name || t("Partner", "Партнёр");
  const game = gameIds.includes(wantedGame as GameId) ? (wantedGame as GameId) : "dash";
  return (
    <main className="reader wide">
      <Link className="back" href="/workspace#play">
        <Icon name="back" size={18} /> {t("Home", "Главная")}
      </Link>
      <p className="kicker">{t("Practice", "Практика")}</p>
      <h1>{t("Games", "Игры")}</h1>
      <p className="intro">
        {t(
          "Short, friendly games built from the lesson you choose. Play alone or pass the screen back and forth. There is no timer and nothing is graded.",
          "Короткие игры по выбранному уроку. Играйте в одиночку или передавайте экран друг другу. Без таймера и без оценок."
        )}
      </p>
      <GameArena
        mode={mode}
        target={rev ? "ru" : "en"}
        journey={journey}
        lesson={current.id}
        game={game}
        lessons={catalogue.map((l) => ({ id: l.id, en: l.en, ru: l.ru }))}
        words={unit.material.words}
        pool={pool}
        phrases={unit.material.phrases}
        names={[me, partner]}
      />
    </main>
  );
}
