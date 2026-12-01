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
  if (url && key) {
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
  if (
    publicPath &&
    !parseStoredMode(request.cookies.get(UI_MODE_COOKIE)?.value)
  ) {
    const mode = modeFromAcceptLanguage(
      request.headers.get("accept-language")
    );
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

export const config = {
  matcher: ["/", "/account/:path*", "/auth/:path*", "/workspace/:path*"],
};