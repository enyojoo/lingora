import Link from "next/link";
import { confirm } from "../../account/actions";
import { LanguagePicker } from "../../language-picker";
import { resolveInterfaceMode } from "../../../lib/locale-server";
import { confirmCopy } from "../../../lib/public-copy";
import { translator } from "../../../lib/demo";

export default async function Confirm({
  searchParams,
}: {
  searchParams: Promise<{
    type?: string;
    ticket?: string;
    token_hash?: string;
  }>;
}) {
  const params = await searchParams;
  const mode = await resolveInterfaceMode();
  const t = translator(mode);
  const kind = params.type === "invite" ? "invite" : "recovery";
  const copy = confirmCopy(mode, kind);
  return (
    <main className="reader landing">
      <Link className="brand" href="/">
        Lingora
      </Link>
      <p className="kicker">
        {t("Lingora · Private space", "Lingora · Личное пространство")}
      </p>
      <LanguagePicker current={mode} />
      <h1>
        {copy.title}
        <br />
        <em>{copy.titleEm}</em>
      </h1>
      <form className="panel settings" action={confirm}>
        {(["type", "ticket", "token_hash"] as const).map((key) => (
          <input key={key} type="hidden" name={key} value={params[key] || ""} />
        ))}
        <label>
          {copy.password}
          <input
            required
            name="password"
            type="password"
            minLength={10}
            autoComplete="new-password"
          />
        </label>
        <p>{copy.hint}</p>
        <button className="primary">{copy.submit}</button>
      </form>
    </main>
  );
}