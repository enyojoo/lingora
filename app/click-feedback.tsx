"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

/** A bar that starts the moment an in-app link is clicked, before the server answers. */
export function ClickFeedback() {
  return <Suspense fallback={null}><RouteFeedback /></Suspense>;
}

function RouteFeedback() {
  const path = usePathname();
  const search = useSearchParams();
  return <NavigationBar key={path + "?" + search.toString()} />;
}

function NavigationBar() {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = (event.target as Element | null)?.closest("a");
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      const href = link.getAttribute("href");
      if (!href || href.startsWith("#")) return;
      let url: URL;
      try {
        url = new URL(href, location.href);
      } catch {
        return;
      }
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      setBusy(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setBusy(false), 8000);
    return () => clearTimeout(timer);
  }, [busy]);

  if (!busy) return null;
  return <div className="click-bar" role="progressbar" aria-label="Loading" />;
}
