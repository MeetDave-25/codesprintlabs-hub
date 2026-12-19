import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

/**
 * Optimistic redirect only: keeps logged-out visitors out of /hub and
 * logged-in users off /login. Every API route still checks the session itself.
 */
export async function proxy(request: NextRequest) {
  const loggedIn = !!(await verifySession(request.cookies.get(SESSION_COOKIE)?.value));
  const path = request.nextUrl.pathname;

  if (!loggedIn && path.startsWith("/hub")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(path)}`;
    return NextResponse.redirect(url);
  }
  if (loggedIn && (path === "/login" || path === "/signup")) {
    const url = request.nextUrl.clone();
    url.pathname = "/hub";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/hub/:path*", "/login", "/signup"],
};
