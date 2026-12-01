"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { backup, type ProgressBackup } from "../../../../lib/backup";
import { translator, type Mode } from "../../../../lib/demo";
import { restore } from "./actions";
export function BackupForm({
  journey,
  owner,
  mode,
  existing,
}: {
  journey: string;
  owner: string;
  mode: Mode;
  existing: string[];
}) {
  const t = translator(mode),
    token = useRef(0);
  const [file, setFile] = useState<ProgressBackup | null>(null),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const missing =
    file?.progress.filter((row) => !existing.includes(row.unit_id)) || [];
  async function preview(f?: File) {
    const selection = ++token.current;
    setFile(null);
    setMessage("");
    if (!f) return;
    try {
      if (f.size > 65536) throw Error();
      const data = backup.parse(JSON.parse(await f.text()));
      if (data.owner !== owner || data.journey !== journey) throw Error();
      if (token.current === selection) setFile(data);
    } catch {
      if (token.current === selection)
        setMessage(
          t(
            "Choose a Lingora progress file from this journey.",
            "Выбери файл прогресса Lingora для этого курса."
          )
        );
    }
  }
  async function apply() {
    if (!file) return;
    setBusy(true);
    try {
      const count = await restore(journey, file);
      setMessage(
        t("Restored checkpoints", "Восстановлено записей") + " · " + count
      );
      setFile(null);
    } catch {
      setMessage(
        t(
          "Restore failed. Try again.",
          "Не удалось восстановить записи. Попробуй ещё раз."
        )
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="reader">
      <Link href="/workspace">← {t("Course map", "Карта курса")}</Link>
      <h1>{t("Progress backup", "Копия прогресса")}</h1>
      <p>
        {t(
          "Download your lesson and monthly review checkpoints. Keep the file somewhere private.",
          "Скачай записи о пройденных уроках и итогах месяца. Храни файл в личном месте."
        )}
      </p>
      <a
        className="primary"
        href={"/workspace/" + journey + "/backup/download"}
        download
      >
        {t("Download JSON", "Скачать JSON")}
      </a>
      <section className="panel">
        <h2>{t("Restore progress", "Восстановление прогресса")}</h2>
        <label>
          {t("Choose a backup to preview", "Выбери копию для просмотра")}
          <input
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={(e) => void preview(e.target.files?.[0])}
          />
        </label>
        {file && (
          <>
            <p>
              {t(
                "Missing checkpoints to restore",
                "Записей для восстановления"
              )}{" "}
              · {missing.length}
            </p>
            <p>
              {t("Existing checkpoints to keep", "Сохраняемые текущие записи")}{" "}
              · {file.progress.length - missing.length}
            </p>
            <ul>
              {missing.map((r) => (
                <li key={r.unit_id}>
                  {r.unit_id} · {r.activity_id}
                </li>
              ))}
            </ul>
            <button disabled={!missing.length || busy} aria-busy={busy} onClick={apply}>
              {t(
                "Restore missing checkpoints",
                "Восстановить недостающие записи"
              )}
            </button>
          </>
        )}
        <p role="status">{message}</p>
      </section>
    </main>
  );
}
