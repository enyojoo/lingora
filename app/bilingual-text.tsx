import type { Mode } from "../lib/demo";
import { bilingualParts } from "../lib/bilingual-ui";

export function Bilingual({
  text,
  mode,
  className,
  block,
}: {
  text: string;
  mode: Mode;
  className?: string;
  /** Stack languages even in inline contexts (nav, buttons). */
  block?: boolean;
}) {
  const parts = bilingualParts(text, mode);
  if (!parts[1]) {
    return <span className={className}>{parts[0]}</span>;
  }
  return (
    <span
      className={[
        "bilingual-line",
        block ? "bilingual-line-block" : undefined,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <span className="bilingual-primary">{parts[0]}</span>
      <span className="bilingual-alt">{parts[1]}</span>
    </span>
  );
}