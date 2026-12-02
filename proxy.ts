import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, safeEqual, sessionToken } from "./lib/auth";

export async function proxy(request: NextRequest) {
  const expected = await sessionToken();
  const got = request.cookies.get(COOKIE)?.value ?? "";
  if (expected && safeEqual(got, expected)) return NextResponse.next();

  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  }
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/((?!login|api/login|_next/static|_next/image|favicon.ico|icon-.*\\.png|manifest.webmanifest|sw.js).*)",
  ],
};
