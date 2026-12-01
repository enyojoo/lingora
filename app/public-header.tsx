import Link from "next/link";
import { LanguagePicker } from "./language-picker";
import { resolveInterfaceMode } from "../lib/locale-server";

export async function PublicHeader() {
  const mode = await resolveInterfaceMode();
  return (
    <header>
      <Link className="brand" href="/">
        <span className="logo" aria-hidden="true" />
        Lingora
      </Link>
      <LanguagePicker current={mode} placement="header" />
    </header>
  );
}