import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * 1) API: refuse changes (POST/PUT/PATCH/DELETE) sent from another website (CSRF).
 *    The session cookie is SameSite=Lax already; this is a second lock on the door.
 * 2) Pages: optimistic redirect only. It keeps logged-out visitors out of /hub and
 *    logged-in users off /login. Every API route still checks the session itself.
 */
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;

  if (path.startsWith("/api/")) {
    if (!SAFE_METHODS.has(request.method) && !sameOrigin(request)) {
      return NextResponse.json({ error: "Cross-site request refused" }, { status: 403 });
    }
    return NextResponse.next();
  }

  const loggedIn = !!(await verifySession(request.cookies.get(SESSION_COOKIE)?.value));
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

/** Browsers always say where a request came from (Sec-Fetch-Site / Origin); other sites don't match. */
function sameOrigin(request: NextRequest) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true; // non-browser clients (scripts, curl) can't carry the victim's cookie anyway
  try {
    return new URL(origin).host === (request.headers.get("x-forwarded-host") ?? request.headers.get("host"));
  } catch {
    return false;
  }
}

export const config = {
  matcher: [
    // Browsers send Origin with every change (POST/PUT/PATCH/DELETE) but not when the hub just reads its own
    // API, so the many reads skip this function (each run counts toward the hosting limits).
    { source: "/api/:path*", has: [{ type: "header", key: "origin" }] },
    // The hub loads its pages ahead of time, about 20 on every visit. They are the same empty shells for
    // everyone, so only real visits need the check.
    { source: "/hub/:path*", missing: [{ type: "header", key: "next-router-prefetch" }] },
    "/login",
    "/signup",
  ],
};
