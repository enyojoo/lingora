import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Offline", robots: { index: false } };

/** Shown by the service worker when a page was never saved and there is no connection. Both languages, always. */
export default function Offline() {
  return (
    <main className="reader" style={{ textAlign: "center", paddingBlock: "18vh" }}>
      <h1>You are offline</h1>
      <p>Check your connection and try again. Pages you opened before are still available.</p>
      <h2 lang="ru" style={{ marginTop: 28 }}>Нет подключения</h2>
      <p lang="ru">Проверьте интернет и попробуйте снова. Страницы, которые вы открывали раньше, остаются доступны.</p>
      <p>
        <Link className="primary" href="/workspace">Open Lingora · Открыть Lingora</Link>
      </p>
    </main>
  );
}
