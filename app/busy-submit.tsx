"use client";

import { useFormStatus } from "react-dom";

/** The label swaps as soon as the form is submitted, before the server action returns. */
export function BusySubmit({
  children,
  pending,
  className = "primary",
}: {
  children: React.ReactNode;
  pending: React.ReactNode;
  className?: string;
}) {
  const status = useFormStatus();
  return (
    <button className={className} disabled={status.pending} aria-busy={status.pending}>
      {status.pending ? pending : children}
    </button>
  );
}
