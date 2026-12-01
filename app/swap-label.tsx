/**
 * A button label that changes with state (Save / Saving…, Listen / Stop) without moving anything:
 * both texts sit in the same spot, the hidden one still reserves its width, so the button never resizes.
 */
export function Swap({ on, idle, active }: { on: boolean; idle: React.ReactNode; active: React.ReactNode }) {
  return (
    <span className="swap">
      <span aria-hidden={on || undefined} className={on ? "swap-off" : undefined}>{idle}</span>
      <span aria-hidden={!on || undefined} className={on ? undefined : "swap-off"}>{active}</span>
    </span>
  );
}
