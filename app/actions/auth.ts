"use server";

import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db, nowIso, tx } from "@/lib/db";
import { hashPassword, passwordProblem, sha256, verifyPassword } from "@/lib/crypto";
import { clearFails, createSession, destroySession, lockedFor, recordFail, requestMeta, secureCookies } from "@/lib/auth";
import { audit } from "@/lib/audit";

export type FormState = { error?: string; fields?: Record<string, string> } | undefined;

// A real hash to compare against when the email is unknown, so both cases take the same time.
let dummy: string | null = null;
const DUMMY = () => (dummy ??= hashPassword("not-a-real-password-0"));

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") || "").trim().toLowerCase();
  const password = String(fd.get("password") || "");
  const { ip } = await requestMeta();
  const keys = ["email:" + email, "ip:" + ip];
  const wait = Math.max(await lockedFor(keys[0]), await lockedFor(keys[1]));
  if (wait) return { error: `Too many failed attempts. Try again in ${Math.ceil(wait / 60000)} minute${wait > 60000 ? "s" : ""}.`, fields: { email } };
  if (!email || !password) return { error: "Enter your email and password.", fields: { email } };

  const u = await db.get<{ id: number; password_hash: string; active: number }>("SELECT id, password_hash, active FROM users WHERE email = ?", [email]);
  const ok = verifyPassword(password, u?.password_hash || DUMMY()) && !!u;
  if (!ok) {
    await recordFail(keys[0]); await recordFail(keys[1], 20);
    await audit(u?.id ?? null, "sign-in failed", email, ip);
    return { error: "Email or password is incorrect.", fields: { email } };
  }
  if (!u.active) return { error: "This account is turned off. Ask the owner to turn it back on.", fields: { email } };
  await clearFails(keys[0]);
  await createSession(u.id);
  await audit(u.id, "signed in", "", ip);
  redirect("/");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

type InviteRow = { id: number; kind: "invite" | "reset"; role: "admin" | "manager" | "team" | null; email: string | null; user_id: number | null; created_by: number; expires_at: string; used_at: string | null; revoked_at: string | null; opened_at: string | null; open_key: string | null };

// A link works exactly once: the moment someone presses "Open invite" it is used up. The form then stays
// open in that one browser tab for FORM_MINUTES so they can create the account; reloading or opening the
// link again anywhere (even in the same browser) shows "already opened". The browser that opened it gets a
// random key in this cookie, so the form can only be finished there.
const INVITE_COOKIE = "ops_ik";
const FORM_MINUTES = 30;
const browserKey = async () => {
  const k = (await cookies()).get(INVITE_COOKIE)?.value;
  return k ? sha256(k) : null;
};

/**
 * Finds a link that can still be used, or explains why not.
 * "view": the link page; an opened link is finished. "accept": the account form; the link must have been
 * opened in this browser within the last FORM_MINUTES.
 */
export async function checkInvite(token: string, mode: "view" | "accept" = "view"): Promise<{ ok: true; invite: InviteRow; userName?: string } | { ok: false; error: string }> {
  const inv = await db.get<InviteRow>("SELECT id, kind, role, email, user_id, created_by, expires_at, used_at, revoked_at, opened_at, open_key FROM invites WHERE token_hash = ?", [sha256(token)]);
  if (!inv) return { ok: false, error: "This link is not valid. Ask for a new one." };
  if (inv.revoked_at) return { ok: false, error: "This link was cancelled. Ask for a new one." };
  if (inv.used_at) return { ok: false, error: "This link has already been used. Each link works once." };
  if (mode === "view" && inv.opened_at) return { ok: false, error: "This link has already been opened. Each link works only once. Ask for a new one." };
  if (mode === "accept") {
    if (!inv.opened_at || inv.open_key !== (await browserKey())) return { ok: false, error: "This link has already been opened somewhere else. Ask for a new one." };
    if (Date.parse(inv.opened_at) + FORM_MINUTES * 6e4 < Date.now()) return { ok: false, error: `The form was open for more than ${FORM_MINUTES} minutes, so the link has expired. Ask for a new one.` };
  } else if (inv.expires_at < nowIso()) return { ok: false, error: "This link has expired. Ask for a new one." };
  if (inv.kind === "reset") {
    const u = await db.get<{ name: string; active: number }>("SELECT name, active FROM users WHERE id = ?", [inv.user_id]);
    if (!u || !u.active) return { ok: false, error: "This account is turned off." };
    return { ok: true, invite: inv, userName: u.name };
  }
  return { ok: true, invite: inv };
}

/** Uses up the link and opens the form in this browser. A button press, so link previews in chat apps cannot use it up. */
export async function openInvite(token: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const chk = await checkInvite(token);
  if (!chk.ok) return chk;
  const jar = await cookies();
  let key = jar.get(INVITE_COOKIE)?.value;
  if (!key) {
    key = randomBytes(32).toString("base64url");
    jar.set(INVITE_COOKIE, key, { httpOnly: true, sameSite: "lax", secure: await secureCookies(), path: "/", maxAge: 30 * 86400 });
  }
  const n = await db.run("UPDATE invites SET opened_at = ?, open_key = ? WHERE id = ? AND opened_at IS NULL", [nowIso(), sha256(key), chk.invite.id]);
  if (!n) return { ok: false, error: "This link has already been opened. Each link works only once. Ask for a new one." };
  return { ok: true };
}

export async function acceptInvite(_: FormState, fd: FormData): Promise<FormState> {
  const token = String(fd.get("token") || "");
  const name = String(fd.get("name") || "").trim();
  const email = String(fd.get("email") || "").trim().toLowerCase();
  const password = String(fd.get("password") || "");
  const confirm = String(fd.get("confirm") || "");
  const fields = { name, email };
  const chk = await checkInvite(token, "accept");
  if (!chk.ok) return { error: chk.error, fields };
  const inv = chk.invite;
  const problem = passwordProblem(password);
  if (problem) return { error: problem, fields };
  if (password !== confirm) return { error: "The two passwords do not match.", fields };

  let userId: number;
  if (inv.kind === "reset") {
    userId = inv.user_id!;
    const hash = hashPassword(password);
    await tx(async (q) => {
      await q.run("UPDATE users SET password_hash = ? WHERE id = ?", [hash, userId]);
      await q.run("DELETE FROM sessions WHERE user_id = ?", [userId]);
      await q.run("UPDATE invites SET used_at = ?, used_by = ? WHERE id = ?", [nowIso(), userId, inv.id]);
    });
    await audit(userId, "password reset with link");
  } else {
    if (name.length < 2 || name.length > 60) return { error: "Enter your name (2 to 60 characters).", fields };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address.", fields };
    if (inv.email && inv.email.toLowerCase() !== email) return { error: "This invite is for a different email address.", fields };
    if (await db.get("SELECT 1 FROM users WHERE email = ?", [email])) return { error: "An account with this email already exists. Sign in instead.", fields };
    const hash = hashPassword(password);
    try {
      userId = await tx(async (q) => {
        // Lock the invite row so one link can never make two accounts.
        const still = await q.get<{ used_at: string | null; revoked_at: string | null }>("SELECT used_at, revoked_at FROM invites WHERE id = ? FOR UPDATE", [inv.id]);
        if (!still || still.used_at || still.revoked_at) throw new Error("used");
        const r = await q.get<{ id: number }>("INSERT INTO users (name, email, password_hash, role, active, invited_by, created_at) VALUES (?,?,?,?,1,?,?) RETURNING id",
          [name, email, hash, inv.role, inv.created_by, nowIso()]);
        await q.run("UPDATE invites SET used_at = ?, used_by = ? WHERE id = ?", [nowIso(), r!.id, inv.id]);
        return r!.id;
      });
    } catch {
      return { error: "This link has already been used, or this email already has an account.", fields };
    }
    await audit(userId, "joined with invite", email, inv.role!);
  }
  await createSession(userId);
  redirect("/");
}
