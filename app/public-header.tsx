import Link from "next/link";
import { LanguagePicker } from "./language-picker";
import { resolveInterfaceMode } from "../lib/locale-server";
import { configured, database } from "../lib/db/server";
import { translator } from "../lib/demo";

/** Whether this visitor already has a session. Never throws: public pages must render regardless. */
export async function signedIn() {
  if (!configured()) return false;
  try {
    const { data } = await (await database()).auth.getUser();
    return Boolean(data.user);
  } catch {
    return false;
  }
}

export async function PublicHeader() {
  const mode = await resolveInterfaceMode();
  const t = translator(mode);
  const here = await signedIn();
  return (
    <header>
      <Link className="brand" href="/">
        <span className="logo" aria-hidden="true" />
        Lingora
      </Link>
      <div className="header-end">
        {here && (
          <Link className="btn primary compact" href="/workspace">
            {t("Open workspace", "Открыть пространство")}
          </Link>
        )}
        <LanguagePicker current={mode} placement="header" />
      </div>
    </header>
  );
}
