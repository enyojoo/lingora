import type { Mode } from "../lib/demo";

function splitBilingual(text: string, mode: Mode): readonly [string, string?] {
  if (mode !== "both") return [text];
  const slash = text.indexOf(" / ");
  if (slash === -1) return [text];
  return [text.slice(0, slash), text.slice(slash + 3)];
}

function Pair({
  parts,
  emphasis,
}: {
  parts: readonly [string, string?];
  emphasis?: boolean;
}) {
  const primary = emphasis ? <em>{parts[0]}</em> : parts[0];
  return (
  <span className={`hero-title-pair${emphasis ? " hero-title-pair-em" : ""}`}>
      <span className="hero-line-primary">{primary}</span>
      {parts[1] && <span className="hero-line-alt">{parts[1]}</span>}
    </span>
  );
}

export function HeroTitle({
  line1,
  line2,
  mode,
}: {
  line1: string;
  line2: string;
  mode: Mode;
}) {
  return (
    <h1 className="hero-title">
      <Pair parts={splitBilingual(line1, mode)} />
      <Pair parts={splitBilingual(line2, mode)} emphasis />
    </h1>
  );
}

export function splitBilingualLine(text: string, mode: Mode) {
  return splitBilingual(text, mode);
}