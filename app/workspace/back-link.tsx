"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "../icons";

/**
 * "Back" for a page that can be reached from several places. When the person came from inside the app it
 * goes back to that page; opened directly (a bookmark, a shared link) it goes to `fallback`.
 */
export function BackLink({ fallback, label }: { fallback: string; label: string }) {
  const router = useRouter();
  return (
    <Link
      className="back"
      href={fallback}
      onClick={(e) => {
        // Plain clicks only: new tab, new window and the like keep their normal behaviour.
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        let internal = false;
        try {
          internal = window.history.length > 1 && new URL(document.referrer).origin === window.location.origin;
        } catch {
          /* no usable referrer: use the fallback */
        }
        if (internal) {
          e.preventDefault();
          router.back();
        }
      }}
    >
      <Icon name="back" size={18} /> {label}
    </Link>
  );
}
