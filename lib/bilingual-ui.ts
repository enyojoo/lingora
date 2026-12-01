import type { Mode } from "./demo";

/**
 * The interface is shown in one language at a time, so text is never split.
 * Kept as a seam so call sites that render a primary line stay simple.
 */
export function bilingualParts(
  text: string,
  mode: Mode
): readonly [string, string?] {
  void mode;
  return [text];
}
