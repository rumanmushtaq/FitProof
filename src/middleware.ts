import { NextResponse, type NextRequest } from "next/server";

/**
 * Edge gate: bounce requests without a session cookie away from /dashboard.
 * Real validation happens server-side in requireUserPage()/requireUser(). Signed-in users are
 * sent away from /login and /register by those pages after validating the session, never here
 * on cookie presence alone (a stale cookie would otherwise cause a redirect loop).
 */
export function middleware(req: NextRequest) {
  const hasSession = req.cookies.has("cl_session");
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/dashboard") && !hasSession) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/dashboard/:path*"] };
