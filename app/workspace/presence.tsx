"use client";
import { startTransition, useEffect } from "react";
import { useRouter } from "next/navigation";
import { touchPresence } from "./actions";

/** Lets a partner see when you are online. Pings once a minute while this tab is visible. */
export function PresencePing({ hasPartner }: { hasPartner: boolean }) {
  const router = useRouter();
  useEffect(() => {
    let live = true;
    const touch = () => {
      if (!live || document.hidden) return;
      void touchPresence().catch(() => {
        /* presence is best effort */
      });
    };
    touch();
    const timer = setInterval(() => {
      touch();
      if (hasPartner && !document.hidden) startTransition(() => router.refresh());
    }, 60000);
    document.addEventListener("visibilitychange", touch);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", touch);
    };
  }, [hasPartner, router]);
  return null;
}
