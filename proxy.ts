import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only: no session cookie, no app. Every page and server
// action still verifies the cookie with firebase-admin (lib/auth/session.ts).
export function proxy(request: NextRequest) {
  if (request.cookies.has("__session")) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except /login, the API (MCP has bearer tokens, health is public),
  // Next internals, Vercel Web Analytics (/_vercel/insights, so visits to the
  // login page are counted too) and static files.
  matcher: ["/((?!login|api/|_next/static|_next/image|_vercel/|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)"],
};
