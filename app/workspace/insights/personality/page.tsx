import Link from "next/link";
import { getWorkspace } from "../../../../lib/workspace";
import { toMode, translator } from "../../../../lib/demo";
import { Icon } from "../../../icons";
import { PersonalityFlow } from "../flows";

import { titled } from "../../../../lib/locale-server";
export default async function PersonalityPage() {
  const { db, user } = await getWorkspace();
  const { data } = await db.from("profiles").select("mode").eq("id", user.id).single();
  const mode = toMode(data?.mode);
  const t = translator(mode);
  return (
    <main className="reader">
      <Link className="back" href="/workspace/insights">
        <Icon name="back" size={18} /> {t("Know each other", "Узнаём друг друга")}
      </Link>
      <p className="kicker">{t("Personality", "Личность")}</p>
      <h1>{t("A short look at how you are", "Короткий взгляд на то, какой вы")}</h1>
      <p className="intro">
        {t(
          "20 statements, about 3 minutes. Based on the Big Five, a well-studied model of personality. It describes tendencies, not who you are, and it is not a medical or diagnostic test.",
          "20 утверждений, около 3 минут. Основано на модели «Большая пятёрка», хорошо изученной в психологии. Это описание склонностей, а не приговор, и это не медицинский или диагностический тест."
        )}
      </p>
      <PersonalityFlow mode={mode} />
    </main>
  );
}

export const generateMetadata = () => titled("Personality", "Личность");
