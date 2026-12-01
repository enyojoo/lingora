import { useState } from "react";

/**
 * A setting that shows the person's choice the moment they make it, while the server catches up in the
 * background. `value` is the choice until the real value (`actual`) matches it; `revert` drops the choice
 * when saving failed. No spinner, no disabled controls.
 */
export function useInstant<T>(actual: T): { value: T; choose: (next: T) => void; revert: () => void } {
  const [choice, setChoice] = useState<{ value: T } | null>(null);
  // The server now agrees: stop overriding (adjusting state while rendering, as React documents).
  if (choice && Object.is(choice.value, actual)) setChoice(null);
  return {
    value: choice ? choice.value : actual,
    choose: (next) => setChoice({ value: next }),
    revert: () => setChoice(null),
  };
}
