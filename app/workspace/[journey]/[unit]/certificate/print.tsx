"use client";
export function Print({ label }: { label: string }) {
  return (
    <button className="screen-only" onClick={() => window.print()}>
      {label}
    </button>
  );
}
