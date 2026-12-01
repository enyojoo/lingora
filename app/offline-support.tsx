"use client";
import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

const subscribe = (callback: () => void) => {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
};

/**
 * Registers the service worker (production only), erases saved private pages when someone reaches
 * sign-in, and tells the person when they are offline and looking at saved pages.
 */
export function OfflineSupport({ mode }: { mode: "en" | "ru" }) {
  const path = usePathname();
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!path.startsWith("/account")) return;
    void navigator.serviceWorker?.ready.then((r) => r.active?.postMessage("clear-private")).catch(() => {});
  }, [path]);

  if (online) return null;
  return (
    <div className="offline-bar" role="status">
      <span>
        {mode === "ru"
          ? "Нет подключения. Показана сохранённая версия."
          : "You are offline. Showing the last saved version."}
      </span>
    </div>
  );
}
