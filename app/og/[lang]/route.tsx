import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { landingCopy } from "../../../lib/public-copy";

/**
 * The link-preview cover is the landing hero, redrawn at 1200x630 in the light theme:
 * header, the sage hero card with headline, intro, the two buttons and the Hello / Привет book.
 * Text comes from the same landing copy so the card and the page never drift apart.
 */
const size = { width: 1200, height: 630 };
const SERIF = "Noto Serif, Noto Serif Cyr";
const SANS = "Noto Sans, Noto Sans Cyr";

const font = (name: string) => readFile(join(process.cwd(), "assets/fonts", name));

export function generateStaticParams() {
  return [{ lang: "en" }, { lang: "ru" }];
}

export async function GET(_req: Request, ctx: { params: Promise<{ lang: string }> }) {
  const { lang } = await ctx.params;
  const mode = lang === "ru" ? "ru" : "en";
  const ru = mode === "ru";
  const c = landingCopy(mode);
  const [serif, serifIt, serifC, serifItC, sans6, sans8, sansC6, sansC8] = await Promise.all([
    font("noto-serif-latin-700-normal.woff"),
    font("noto-serif-latin-700-italic.woff"),
    font("noto-serif-cyrillic-700-normal.woff"),
    font("noto-serif-cyrillic-700-italic.woff"),
    font("noto-sans-latin-600-normal.woff"),
    font("noto-sans-latin-800-normal.woff"),
    font("noto-sans-cyrillic-600-normal.woff"),
    font("noto-sans-cyrillic-800-normal.woff"),
  ]);

  // Real landing sizes (CSS px at a 1280 laptop) times S, so proportions match the page.
  const S = 1.08;
  const px = (n: number) => Math.round(n * S * 10) / 10;
  // A plain asterisk glyph from the cover font: satori cannot rotate thin shapes or draw SVG strokes
  // reliably, and the ✳ character would become a colour emoji.
  const star = (
    <div style={{ display: "flex", width: px(20), height: px(20), flexShrink: 0, marginTop: px(1), fontSize: px(34), lineHeight: 1, justifyContent: "center", color: "#254e41" }}>*</div>
  );
  const bubble = {
    display: "flex",
    position: "absolute",
    padding: `${px(12)}px ${px(18)}px`,
    fontSize: px(20),
    fontWeight: 800,
    fontFamily: SANS,
    boxShadow: `0 ${px(4)}px 0 rgba(0,0,0,0.1)`,
  } as const;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", background: "#fbf5e9", color: "#25322d", fontFamily: SANS, padding: "0 40px" }}>
        {/* header: the real logo and wordmark, language picker */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: px(64), padding: "0 4px" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <svg width={px(36)} height={px(36)} viewBox="0 0 48 48">
              <rect width="48" height="48" rx="12" fill="#28584b" />
              <path d="M17 17h18v14h-3v5l-7-5h-8z" fill="#e5baae" />
              <path d="M9 10h22v15H18l-7 6v-6H9z" fill="#faf8f3" />
            </svg>
            <div style={{ display: "flex", marginLeft: px(10), fontSize: px(28), fontWeight: 700, fontFamily: SERIF, letterSpacing: -1, color: "#1d4a3b" }}>Lingora</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", padding: `${px(8)}px ${px(16)}px`, border: "2px solid #e5dac3", borderRadius: 999, background: "#fffdf7", boxShadow: "0 3px 0 #e5dac3", fontSize: px(12), fontWeight: 800, letterSpacing: 1 }}>
            {ru ? "RU" : "EN"}
            <svg width={px(12)} height={px(12)} viewBox="0 0 12 12" style={{ marginLeft: px(14) }}>
              <path d="M2 4l4 4 4-4" fill="none" stroke="#25322d" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>

        {/* hero card */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            position: "relative",
            overflow: "hidden",
            height: px(440),
            marginTop: px(22),
            marginBottom: 6,
            padding: `0 ${px(64)}px`,
            border: "2px solid #e5dac3",
            borderRadius: px(32),
            boxShadow: `0 ${px(8)}px 0 #e5dac3`,
            background: "linear-gradient(150deg, #e1eee3, #f5ead3)",
          }}
        >
          <div style={{ position: "absolute", right: px(-40), top: px(-90), width: px(420), height: px(300), borderRadius: px(210), background: "rgba(240,185,74,0.34)", display: "flex" }} />

          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", width: px(440) }}>
            <div style={{ display: "flex", flexDirection: "column", fontFamily: SERIF, fontSize: px(ru ? 34 : 39), lineHeight: 1.06, letterSpacing: -1 }}>
              <div style={{ display: "flex" }}>{c.titleLine1}</div>
              <div style={{ display: "flex", marginTop: px(16), fontStyle: "italic", color: "#a8444f" }}>{c.titleLine2}</div>
            </div>
            <div style={{ display: "flex", marginTop: px(15), fontSize: px(16.5), lineHeight: 1.5, fontWeight: 600, color: "#5b6a61" }}>{c.subtitle}</div>
            <div style={{ display: "flex", alignItems: "center", marginTop: px(24) }}>
              <div style={{ display: "flex", alignItems: "center", padding: `0 ${px(22)}px`, height: px(50), borderRadius: px(16), background: "#2b6a55", boxShadow: `0 ${px(4)}px 0 #1b4638`, color: "#fff", fontSize: px(15), fontWeight: 800 }}>
                {c.create} →
              </div>
              <div style={{ display: "flex", alignItems: "center", marginLeft: px(12), padding: `0 ${px(18)}px`, height: px(46), borderRadius: px(14), border: "2px solid #e5dac3", background: "#fffdf7", boxShadow: "0 3px 0 #e5dac3", fontSize: px(15), fontWeight: 800 }}>
                {c.signIn}
              </div>
            </div>
          </div>

          {/* the Hello / Привет book, same build as app/cover.tsx */}
          <div style={{ display: "flex", position: "relative", flex: 1, height: px(400), alignItems: "center", justifyContent: "center" }}>
            <div
              style={{
                display: "flex",
                position: "relative",
                overflow: "hidden",
                width: px(248),
                height: px(324),
                background: "#f6eacf",
                borderLeft: `${px(11)}px solid #477560`,
                borderRadius: `${px(4)}px ${px(18)}px ${px(16)}px ${px(4)}px`,
                transform: "rotate(-6deg)",
                boxShadow: `${px(5)}px ${px(6)}px 0 #dfdbc7, ${px(9)}px ${px(12)}px 0 #849b86, ${px(16)}px ${px(22)}px ${px(28)}px rgba(35,60,48,0.2)`,
              }}
            >
              <div style={{ position: "absolute", left: px(-132), bottom: px(-52), width: px(372), height: px(146), borderRadius: px(186), background: "#a9b998", transform: "rotate(22deg)", display: "flex" }} />
              <div style={{ position: "absolute", right: px(-95), bottom: px(-84), width: px(372), height: px(146), borderRadius: px(186), background: "#3d6a58", transform: "rotate(-20deg)", display: "flex" }} />
              <div style={{ position: "absolute", right: px(20), bottom: px(64), width: px(76), height: px(76), borderRadius: px(38), background: "#ce9872", display: "flex" }} />
              <div style={{ position: "absolute", left: px(28), bottom: px(14), display: "flex", fontSize: px(11), fontWeight: 800, letterSpacing: 2, color: "#fff" }}>EN &nbsp;/&nbsp; RU</div>
              <div style={{ display: "flex", flexDirection: "column", padding: `${px(22)}px ${px(24)}px ${px(16)}px ${px(17)}px`, color: "#254e41", fontFamily: SERIF, width: "100%" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", fontSize: px(20), fontWeight: 700 }}>
                  <div style={{ display: "flex" }}>Lingora</div>
                  {star}
                </div>
                <div style={{ display: "flex", fontSize: px(ru ? 50 : 60), fontStyle: "italic", letterSpacing: -3, marginTop: px(18) }}>{ru ? "Привет" : "Hello"}</div>
                <div style={{ display: "flex", fontSize: px(24), fontWeight: 700, marginTop: px(4) }}>{ru ? "Hello" : "Привет"}</div>
              </div>
            </div>
            <div style={{ ...bubble, top: px(2), left: px(-4), background: "#fffdf7", color: "#1d4a3b", borderRadius: `${px(22)}px ${px(22)}px ${px(22)}px ${px(7)}px` }}>{ru ? "Привет!" : "Hello!"}</div>
            <div style={{ ...bubble, bottom: px(6), right: px(-6), background: "#d9777f", color: "#fff", borderRadius: `${px(22)}px ${px(22)}px ${px(7)}px ${px(22)}px` }}>{ru ? "Hello!" : "Привет!"}</div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Noto Serif", data: serif, style: "normal", weight: 700 },
        { name: "Noto Serif", data: serifIt, style: "italic", weight: 700 },
        { name: "Noto Serif Cyr", data: serifC, style: "normal", weight: 700 },
        { name: "Noto Serif Cyr", data: serifItC, style: "italic", weight: 700 },
        { name: "Noto Sans", data: sans6, style: "normal", weight: 600 },
        { name: "Noto Sans", data: sans8, style: "normal", weight: 800 },
        { name: "Noto Sans Cyr", data: sansC6, style: "normal", weight: 600 },
        { name: "Noto Sans Cyr", data: sansC8, style: "normal", weight: 800 },
      ],
      headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800" },
    }
  );
}
