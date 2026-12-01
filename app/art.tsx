/* Original vector illustrations. Colours come from the theme tokens in globals.css. */
const f = (v: string) => ({ fill: `var(${v})` });

export function LessonArt() {
  return (
    <svg className="art" viewBox="0 0 240 190" role="presentation" aria-hidden="true">
      <circle cx="170" cy="50" r="34" fill="#f0b94a" />
      <circle cx="170" cy="50" r="46" fill="#f0b94a" opacity="0.22" />
      <path d="M0 190V140c40-34 82-34 120-8 40 26 82 22 120-12v70z" fill="#a9d1bb" opacity="0.55" />
      <path d="M0 190v-30c36-20 70-14 104 4s90 22 136-6v32z" fill="#143f31" opacity="0.55" />
      {/* open book */}
      <g transform="translate(58 78)">
        <path d="M62 14c-16-10-40-10-58-4v70c18-6 42-6 58 4z" fill="#fffdf7" />
        <path d="M62 14c16-10 40-10 58-4v70c-18-6-42-6-58 4z" fill="#f6eacf" />
        <path d="M62 14v70" stroke="#2b6a55" strokeWidth="3" />
        <path d="M14 30c12-3 28-3 40 2M14 44c12-3 28-3 40 2M14 58c12-3 28-3 40 2" stroke="#2b6a55" strokeWidth="3" strokeLinecap="round" opacity="0.35" fill="none" />
        <path d="M74 32c12-5 28-5 40-2M74 46c12-5 28-5 40-2" stroke="#d9777f" strokeWidth="3" strokeLinecap="round" opacity="0.7" fill="none" />
      </g>
      {/* speech bubbles */}
      <g>
        <path d="M18 20h54a10 10 0 0 1 10 10v18a10 10 0 0 1-10 10H46l-12 12v-12H18a10 10 0 0 1-10-10V30a10 10 0 0 1 10-10z" fill="#fffdf7" />
        <text x="45" y="46" textAnchor="middle" fontFamily="ui-rounded, system-ui, sans-serif" fontWeight="800" fontSize="15" fill="#1d4a3b">Hi!</text>
      </g>
      <g>
        <path d="M150 112h56a10 10 0 0 1 10 10v14a10 10 0 0 1-10 10h-8v12l-12-12h-36a10 10 0 0 1-10-10v-14a10 10 0 0 1 10-10z" fill="#d9777f" />
        <text x="178" y="138" textAnchor="middle" fontFamily="ui-rounded, system-ui, sans-serif" fontWeight="800" fontSize="14" fill="#fff">Привет</text>
      </g>
    </svg>
  );
}

export function DailyArt() {
  return (
    <svg className="art" viewBox="0 0 200 150" role="presentation" aria-hidden="true">
      <circle cx="100" cy="76" r="62" style={f("--surface")} opacity="0.55" />
      <path d="M26 22h74a12 12 0 0 1 12 12v30a12 12 0 0 1-12 12H62L44 94V76H26a12 12 0 0 1-12-12V34a12 12 0 0 1 12-12z" style={f("--green")} />
      <path d="M100 56h74a12 12 0 0 1 12 12v30a12 12 0 0 1-12 12h-18v18l-18-18h-38a12 12 0 0 1-12-12V68a12 12 0 0 1 12-12z" fill="#d9777f" />
      <path d="M130 100c-14-9-20-16-20-24a10 10 0 0 1 20-3 10 10 0 0 1 20 3c0 8-6 15-20 24z" fill="#fffdf7" />
      <circle cx="44" cy="50" r="4" style={f("--surface")} />
      <circle cx="62" cy="50" r="4" style={f("--surface")} />
      <circle cx="80" cy="50" r="4" style={f("--surface")} />
      <path d="M168 20l4 9 9 4-9 4-4 9-4-9-9-4 9-4z" fill="#f0b94a" />
    </svg>
  );
}

export function EmptyArt({ kind }: { kind: "tasks" | "photos" }) {
  return (
    <svg className="art small" viewBox="0 0 160 120" role="presentation" aria-hidden="true">
      <ellipse cx="80" cy="104" rx="56" ry="8" style={f("--line")} opacity="0.7" />
      {kind === "tasks" ? (
        <>
          <rect x="40" y="14" width="80" height="88" rx="12" style={f("--surface")} stroke="var(--line)" strokeWidth="3" />
          <rect x="62" y="8" width="36" height="14" rx="7" fill="#2b6a55" />
          <path d="M54 44l6 6 10-12" stroke="#2b6a55" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M80 44h26M80 66h26M80 86h20" stroke="var(--line)" strokeWidth="4" strokeLinecap="round" />
          <circle cx="58" cy="66" r="6" fill="none" stroke="#d9777f" strokeWidth="3" />
          <circle cx="58" cy="86" r="6" fill="none" stroke="#f0b94a" strokeWidth="3" />
        </>
      ) : (
        <>
          <rect x="26" y="30" width="78" height="62" rx="10" fill="#f6eacf" transform="rotate(-8 65 61)" />
          <rect x="52" y="22" width="84" height="66" rx="10" style={f("--surface")} stroke="var(--line)" strokeWidth="3" />
          <rect x="60" y="30" width="68" height="50" rx="6" fill="#a9d1bb" />
          <circle cx="112" cy="44" r="8" fill="#f0b94a" />
          <path d="M60 80l22-24 16 16 10-8 20 16z" fill="#2b6a55" />
          <path d="M44 22c-6-10-18-4-12 6 3 4 12 10 12 10s9-6 12-10c6-10-6-16-12-6z" fill="#d9777f" transform="translate(-14 -6) scale(0.9)" />
        </>
      )}
    </svg>
  );
}
