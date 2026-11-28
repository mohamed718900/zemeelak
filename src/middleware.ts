import { NextResponse, type NextRequest } from "next/server";

// Send bare "/" to the visitor's language (Arabic by default), and add basic security headers.
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/") {
    const lang = req.headers.get("accept-language")?.toLowerCase().startsWith("en") ? "en" : "ar";
    return NextResponse.redirect(new URL(`/${lang}`, req.url));
  }
  const res = NextResponse.next();
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  // The chat widget page must be embeddable on customers' sites; everything else must not be framed.
  if (!pathname.startsWith("/widget/")) res.headers.set("X-Frame-Options", "SAMEORIGIN");
  return res;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|widget.js).*)"] };
