import { NextResponse, type NextRequest } from "next/server";

/** Tells the dashboard pages which address was asked for, so someone who must sign in first is taken there afterwards. */
export function proxy(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set("x-asked-for", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.next({ request: { headers } });
}
export const config = { matcher: ["/((?!_next/|api/|evidence/|login|signup|forgot|join/|verify/|.*\\.[a-z0-9]+$).*)"] };
