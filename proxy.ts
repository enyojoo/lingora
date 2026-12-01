import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import {
  UI_MODE_COOKIE,
  modeFromAcceptLanguage,
  parseStoredMode,
} from "./lib/locale";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (url && key && !sessionFresh(request)) {
    const db = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(items) {
          for (const { name, value } of items) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of items)
            response.cookies.set(name, value, options);
        },
      },
    });
    await db.auth.getClaims();
  }

  const path = request.nextUrl.pathname;
  const publicPath =
    path === "/" ||
    path.startsWith("/account") ||
    path.startsWith("/join") ||
    path.startsWith("/auth/");
  // A shared link such as /?lang=ru opens in that language and remembers it.
  const asked = parseStoredMode(request.nextUrl.searchParams.get("lang") ?? undefined);
  if (
    publicPath &&
    (asked || !parseStoredMode(request.cookies.get(UI_MODE_COOKIE)?.value))
  ) {
    const mode =
      asked ?? modeFromAcceptLanguage(request.headers.get("accept-language"));
    if (asked) {
      // Make this very request see the choice, keeping any session cookies already set.
      const carried = response.cookies.getAll();
      request.cookies.set(UI_MODE_COOKIE, mode);
      response = NextResponse.next({ request });
      for (const c of carried) response.cookies.set(c);
    }
    response.cookies.set(UI_MODE_COOKIE, mode, {
      path: "/",
      maxAge: 60 * 60 * 24 * 400,
      sameSite: "lax",
    });
  }

  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

/** Skip the Auth round trip while the access token still has a couple of minutes left. */
function sessionFresh(request: NextRequest) {
  const bits = request.cookies.getAll().filter((c) => /-auth-token(?:\.\d+)?$/.test(c.name));
  const whole = bits.find((c) => c.name.endsWith("-auth-token"));
  const raw = whole
    ? whole.value
    : bits
        .sort((a, b) => Number(a.name.split(".").pop()) - Number(b.name.split(".").pop()))
        .map((c) => c.value)
        .join("");
  if (!raw) return false;
  let text = raw;
  if (text.startsWith("base64-")) {
    try {
      text = Buffer.from(text.slice("base64-".length), "base64url").toString("utf8");
    } catch {
      return false;
    }
  }
  try {
    const expires = (JSON.parse(text) as { expires_at?: unknown }).expires_at;
    return typeof expires === "number" && expires * 1000 > Date.now() + 120_000;
  } catch {
    return false;
  }
}

export const config = {
  matcher: ["/", "/account/:path*", "/auth/:path*", "/workspace/:path*"],
};