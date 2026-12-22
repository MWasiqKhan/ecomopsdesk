// Sessions live in the database. The browser only holds a random token in an
// httpOnly cookie; the database stores its SHA-256, so a copied database cannot be
// used to sign in.
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db, nowIso } from "./db";
import { newToken, sha256 } from "./crypto";
import type { Role } from "./config";
import type { Who } from "./perm";

const COOKIE = "ops_session";
const DAYS = 7;

export type SessionUser = { id: number; name: string; email: string; role: Role };

export async function secureCookies(): Promise<boolean> {
  if (process.env.OPS_SECURE_COOKIES === "1") return true;
  if (process.env.OPS_SECURE_COOKIES === "0") return false;
  return (await headers()).get("x-forwarded-proto") === "https";
}

export async function requestMeta() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip") || "local";
  return { ip, ua: (h.get("user-agent") || "").slice(0, 300) };
}

export async function createSession(userId: number) {
  const token = newToken();
  const { ip, ua } = await requestMeta();
  const now = new Date();
  const exp = new Date(now.getTime() + DAYS * 864e5);
  await db.run("INSERT INTO sessions (id, user_id, created_at, expires_at, last_seen_at, ip, user_agent) VALUES (?,?,?,?,?,?,?)",
    [sha256(token), userId, now.toISOString(), exp.toISOString(), now.toISOString(), ip, ua]);
  await db.run("UPDATE users SET last_login_at = ? WHERE id = ?", [now.toISOString(), userId]);
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: await secureCookies(), path: "/", expires: exp });
}

export async function destroySession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await db.run("DELETE FROM sessions WHERE id = ?", [sha256(t)]);
  jar.delete(COOKIE);
}

/** The signed-in user for this request, or null. Expired sessions and turned-off accounts count as signed out. */
export const currentUser = cache(async (): Promise<(SessionUser & { sessionId: string }) | null> => {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const id = sha256(t);
  const row = await db.get<{ sid: string; expires_at: string; last_seen_at: string; id: number; name: string; email: string; role: Role; active: number }>(
    `SELECT s.id AS sid, s.expires_at, s.last_seen_at, u.id, u.name, u.email, u.role, u.active
     FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`, [id]);
  if (!row || !row.active || row.expires_at < nowIso()) {
    if (row) await db.run("DELETE FROM sessions WHERE id = ?", [id]);
    return null;
  }
  // Keep active people signed in: refresh at most once an hour.
  if (Date.now() - Date.parse(row.last_seen_at) > 36e5) {
    await db.run("UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?", [nowIso(), new Date(Date.now() + DAYS * 864e5).toISOString(), id]);
  }
  return { id: row.id, name: row.name, email: row.email, role: row.role, sessionId: row.sid };
});

export async function requireUser(): Promise<SessionUser & { sessionId: string }> {
  const u = await currentUser();
  if (!u) redirect("/login");
  return u;
}

/** For pages: signed-in users without the right are sent home. */
export async function requireCan(check: (u: Who) => boolean) {
  const u = await requireUser();
  if (!check(u)) redirect("/");
  return u;
}

// ----- failed sign-in limits -----
const MAX_FAILS = 5, WINDOW_MS = 15 * 6e4, LOCK_MS = 15 * 6e4;

export async function lockedFor(key: string): Promise<number> {
  const r = await db.get<{ locked_until: string | null }>("SELECT locked_until FROM login_attempts WHERE key = ?", [key]);
  if (!r?.locked_until) return 0;
  const ms = Date.parse(r.locked_until) - Date.now();
  return ms > 0 ? ms : 0;
}

export async function recordFail(key: string, max = MAX_FAILS) {
  const r = await db.get<{ fails: number; first_at: string }>("SELECT fails, first_at FROM login_attempts WHERE key = ?", [key]);
  const now = Date.now();
  if (!r || now - Date.parse(r.first_at) > WINDOW_MS) {
    await db.run("INSERT INTO login_attempts (key, fails, first_at, locked_until) VALUES (?,1,?,NULL) ON CONFLICT (key) DO UPDATE SET fails = 1, first_at = EXCLUDED.first_at, locked_until = NULL", [key, new Date(now).toISOString()]);
    return;
  }
  const fails = r.fails + 1;
  await db.run("UPDATE login_attempts SET fails = ?, locked_until = ? WHERE key = ?", [fails, fails >= max ? new Date(now + LOCK_MS).toISOString() : null, key]);
}

export const clearFails = (key: string) => db.run("DELETE FROM login_attempts WHERE key = ?", [key]);
