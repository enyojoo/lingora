import Link from "next/link";
import { Cover } from "./cover";
import { HeroTitle, splitBilingualLine } from "./hero-title";
import { PublicHeader } from "./public-header";
import { resolveInterfaceMode } from "../lib/locale-server";
import { landingCopy } from "../lib/public-copy";

export default async function Landing() {
  const mode = await resolveInterfaceMode();
  const copy = landingCopy(mode);
  const subtitle = splitBilingualLine(copy.subtitle, mode);
  return (
    <>
      <PublicHeader />
      <main>
        <section className="hero">
          <div className="hero-copy">
            <HeroTitle line1={copy.titleLine1} line2={copy.titleLine2} mode={mode} />
            <p className="intro hero-intro">
              {subtitle[1] ? (
                <span className="hero-tagline-both">
                  <span>{subtitle[0]}</span>
                  <span className="hero-tagline-sep" aria-hidden="true">
                    ·
                  </span>
                  <span className="hero-tagline-ru">{subtitle[1]}</span>
                </span>
              ) : (
                subtitle[0]
              )}
            </p>
            <div className="row landing-actions">
              <Link className="primary" href="/account">
                {copy.signIn} →
              </Link>
            </div>
          </div>
          <Cover />
        </section>
      </main>
    </>
  );
}