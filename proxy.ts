// Gives the browser its invite key (cookie ops_ik) as soon as an invite page loads. If the key were
// first set inside the "Open invite" action, Next.js would re-render the page after the action, and the
// just-opened link would show "already opened" instead of the form.
import { NextResponse, type NextRequest } from "next/server";

export function proxy(req: NextRequest) {
  const res = NextResponse.next();
  if (!req.cookies.get("ops_ik")) {
    const key = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
    const secure = process.env.OPS_SECURE_COOKIES === "1" || (process.env.OPS_SECURE_COOKIES !== "0" && req.headers.get("x-forwarded-proto") === "https");
    res.cookies.set("ops_ik", key, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 30 * 86400 });
  }
  return res;
}

export const config = { matcher: "/invite/:path*" };
