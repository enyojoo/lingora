"use client";

import { useFormStatus } from "react-dom";
import { Swap } from "./swap-label";

/** The label swaps as soon as the form is submitted, before the server action returns. */
export function BusySubmit({
  children,
  pending,
  className = "primary",
  disabled = false,
}: {
  children: React.ReactNode;
  pending: React.ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  const status = useFormStatus();
  return (
    <button className={className} disabled={status.pending || disabled} aria-busy={status.pending}>
      <Swap on={status.pending} idle={children} active={pending} />
    </button>
  );
}
