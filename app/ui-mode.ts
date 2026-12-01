"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import type { Mode } from "../lib/demo";
import { UI_MODE_COOKIE } from "../lib/locale";

export async function setVisitorUiMode(mode: Mode) {
  const jar = await cookies();
  jar.set(UI_MODE_COOKIE, mode, {
    path: "/",
    maxAge: 60 * 60 * 24 * 400,
    sameSite: "lax",
  });
  revalidatePath("/", "layout");
}