import type { Metadata } from "next";
import Link from "next/link";
import { Icon, IconBadge, type IconName } from "./icons";
import { Cover } from "./cover";
import { HeroTitle, splitBilingualLine } from "./hero-title";
import { PublicHeader, signedIn } from "./public-header";
import { resolveInterfaceMode } from "../lib/locale-server";
import { landingCopy } from "../lib/public-copy";
import { siteMeta } from "../lib/site-meta";

/** The landing page is the one page that should be found: its own full title, and its own address as canonical. */
export async function generateMetadata(): Promise<Metadata> {
  const mode = await resolveInterfaceMode();
  return { title: { absolute: siteMeta[mode].title }, alternates: { canonical: "/" } };
}

export default async function Landing() {
  const mode = await resolveInterfaceMode();
  const copy = landingCopy(mode);
  const subtitle = splitBilingualLine(copy.subtitle, mode);
  const here = await signedIn();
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
              {here ? (
                <Link className="primary" href="/workspace">
                  {copy.open} →
                </Link>
              ) : (
                <>
                  <Link className="primary" href="/account/new">
                    {copy.create} →
                  </Link>
                  <Link className="btn" href="/account">
                    {copy.signIn}
                  </Link>
                </>
              )}
            </div>
          </div>
          <Cover />
        </section>

        <section className="landing-section" aria-labelledby="features-title">
          <h2 id="features-title">{copy.featuresTitle}</h2>
          <div className="feature-grid">
            {copy.features.map((f, i) => (
              <article className="feature" key={f.title}>
                <IconBadge name={f.icon as IconName} tone={i % 3 === 0 ? "green" : i % 3 === 1 ? "rose" : "gold"} />
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section" aria-labelledby="steps-title">
          <h2 id="steps-title">{copy.stepsTitle}</h2>
          <ol className="steps3">
            {copy.steps.map((text, i) => (
              <li key={i}>
                <span className="step-no" aria-hidden="true">{i + 1}</span>
                <span>{text}</span>
              </li>
            ))}
          </ol>
        </section>

        <p className="landing-tagline">{copy.tagline}</p>

        <section className="cta-band">
          <div>
            <h2>
              <Icon name="lock" size={22} /> {copy.privateTitle}
            </h2>
            <p>{copy.privateText}</p>
          </div>
          <Link className="primary" href={here ? "/workspace" : "/account/new"}>
            {here ? copy.open : copy.create} →
          </Link>
        </section>
      </main>
    </>
  );
}