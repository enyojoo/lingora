"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { touchPresence } from "./actions";

/** Lets a partner see when you are online. Pings once a minute while this tab is visible. */
export function PresencePing({ hasPartner }: { hasPartner: boolean }) {
  const router = useRouter();
  useEffect(() => {
    let live = true;
    const ping = async () => {
      if (!live || document.hidden) return;
      try {
        await touchPresence();
        if (hasPartner) router.refresh();
      } catch {
        /* presence is best effort */
      }
    };
    void ping();
    const timer = setInterval(ping, 60000);
    document.addEventListener("visibilitychange", ping);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ping);
    };
  }, [hasPartner, router]);
  return null;
}
