import Link from "next/link";
import { getWorkspace } from "../../../../lib/workspace";
import { toMode, translator } from "../../../../lib/demo";
import type { LoveKey } from "../../../../lib/insights";
import { Icon } from "../../../icons";
import { LoveFlow } from "../flows";
import { LoveGuide } from "../guide";

import { titled } from "../../../../lib/locale-server";
export default async function LovePage() {
  const { db, user } = await getWorkspace();
  const [profile, mine] = await Promise.all([
    db.from("profiles").select("mode").eq("id", user.id).single(),
    db.from("insights").select("love_receive,love_give,love_note").eq("user_id", user.id).maybeSingle(),
  ]);
  const mode = toMode(profile.data?.mode);
  const t = translator(mode);
  return (
    <main className="reader">
      <Link className="back" href="/workspace/insights">
        <Icon name="back" size={18} /> {t("Know each other", "Узнаём друг друга")}
      </Link>
      <p className="kicker">{t("Love languages", "Языки любви")}</p>
      <h1>{t("How do you feel most loved?", "Как вы лучше всего чувствуете любовь?")}</h1>
      <p className="intro">
        {t(
          "A starting point for talking about it, not a verdict. Your answers can change as you do.",
          "Это повод поговорить, а не приговор. Ответы могут меняться вместе с вами."
        )}
      </p>
      <LoveGuide mode={mode} />
      <LoveFlow
        mode={mode}
        initial={{
          receive: (mine.data?.love_receive as LoveKey[] | null) ?? null,
          give: (mine.data?.love_give as LoveKey[] | null) ?? null,
          note: mine.data?.love_note ?? "",
        }}
      />
    </main>
  );
}

export const generateMetadata = () => titled("Love languages", "Языки любви");
