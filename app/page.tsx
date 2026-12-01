import Link from "next/link";
import { LanguagePicker } from "./language-picker";
import { resolveInterfaceMode } from "../lib/locale-server";
import { landingCopy } from "../lib/public-copy";
import { translator } from "../lib/demo";

export default async function Landing() {
  const mode = await resolveInterfaceMode();
  const copy = landingCopy(mode);
  const t = translator(mode);
  const lines = copy.title.split("\n");
  return (
    <main className="landing">
      <section className="landing-card panel">
        <p className="kicker">{copy.kicker}</p>
        <h1>
          {lines[0]}
          {lines[1] && (
            <>
              <br />
              <em>{lines[1]}</em>
            </>
          )}
        </h1>
        <p className="intro">{copy.subtitle}</p>
        <div className="row landing-actions">
          <Link className="primary" href="/account">
            {copy.signIn} →
          </Link>
        </div>
        <LanguagePicker current={mode} />
        <p className="screen-only muted-hint">
          {t(
            "Interface language follows your browser until you choose above or sign in.",
            "Язык интерфейса совпадает с языком браузера, пока вы не выберете другой или не войдёте."
          )}
        </p>
      </section>
    </main>
  );
}