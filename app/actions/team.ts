"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { db, nowIso, tx } from "@/lib/db";
import { newToken, sha256, verifyPassword, hashPassword, passwordProblem } from "@/lib/crypto";
import { currentUser } from "@/lib/auth";
import { can, canManageUser, inviteRoles } from "@/lib/perm";
import { audit } from "@/lib/audit";
import type { Role } from "@/lib/config";

export type Res = { ok: true; link?: string; message?: string } | { ok: false; error: string };

async function baseUrl() {
  if (process.env.OPS_PUBLIC_URL) return process.env.OPS_PUBLIC_URL.replace(/\/$/, "");
  const h = await headers();
  return `${h.get("x-forwarded-proto") || "http"}://${h.get("x-forwarded-host") || h.get("host")}`;
}
const target = (id: number) => db.get<{ id: number; name: string; email: string; role: Role; active: number }>("SELECT id, name, email, role, active FROM users WHERE id = ?", [id]);

export async function createInvite(fd: FormData): Promise<Res> {
  const me = await currentUser();
  if (!me || !can.invite(me)) return { ok: false, error: "Only an admin, the owner or the developer can invite people." };
  const role = String(fd.get("role"));
  if (role !== "admin" && role !== "team") return { ok: false, error: "Choose Admin or Team." };
  if (!inviteRoles(me).includes(role)) return { ok: false, error: "Admins can invite Team members only." };
  const email = String(fd.get("email") || "").trim().toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "That email address is not valid." };
  if (email && await db.get("SELECT 1 FROM users WHERE email = ?", [email])) return { ok: false, error: "Someone already has an account with this email." };
  const days = Math.min(14, Math.max(1, Number(fd.get("days")) || 7));
  const note = String(fd.get("note") || "").trim().slice(0, 80);
  const token = newToken();
  await db.run("INSERT INTO invites (token_hash, kind, role, email, note, created_by, created_at, expires_at) VALUES (?,?,?,?,?,?,?,?)",
    [sha256(token), "invite", role, email || null, note, me.id, nowIso(), new Date(Date.now() + days * 864e5).toISOString()]);
  await audit(me.id, "created invite", email || note || "(no email)", role);
  revalidatePath("/team");
  return { ok: true, link: `${await baseUrl()}/invite/${token}` };
}

export async function revokeInvite(id: number): Promise<Res> {
  const me = await currentUser();
  if (!me || !can.invite(me)) return { ok: false, error: "You cannot cancel links." };
  // Admins may cancel only the invites they made themselves.
  const n = can.manageTeam(me)
    ? await db.run("UPDATE invites SET revoked_at = ? WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL", [nowIso(), id])
    : await db.run("UPDATE invites SET revoked_at = ? WHERE id = ? AND created_by = ? AND kind = 'invite' AND used_at IS NULL AND revoked_at IS NULL", [nowIso(), id, me.id]);
  if (!n) return { ok: false, error: "This link was already used or cancelled." };
  await audit(me.id, "cancelled link", String(id));
  revalidatePath("/team");
  return { ok: true };
}

export async function setRole(userId: number, role: string): Promise<Res> {
  const me = await currentUser(), t = await target(userId);
  if (!me || !t) return { ok: false, error: "Account not found." };
  if (role !== "admin" && role !== "team") return { ok: false, error: "Choose Admin or Team." };
  if (t.role === "owner") return { ok: false, error: "The owner's role changes only by transferring ownership." };
  if (!canManageUser(me, t)) return { ok: false, error: "You cannot change this account." };
  await db.run("UPDATE users SET role = ? WHERE id = ?", [role, userId]);
  await audit(me.id, "changed role", t.email, `${t.role} → ${role}`);
  revalidatePath("/team");
  return { ok: true };
}

export async function setActive(userId: number, active: boolean): Promise<Res> {
  const me = await currentUser(), t = await target(userId);
  if (!me || !t) return { ok: false, error: "Account not found." };
  if (!canManageUser(me, t)) return { ok: false, error: "You cannot change this account." };
  if (t.role === "owner" && !active && me.role !== "developer") return { ok: false, error: "The owner's account cannot be turned off." };
  await tx(async (q) => {
    await q.run("UPDATE users SET active = ? WHERE id = ?", [active ? 1 : 0, userId]);
    if (!active) await q.run("DELETE FROM sessions WHERE user_id = ?", [userId]);
  });
  await audit(me.id, active ? "turned account on" : "turned account off", t.email);
  revalidatePath("/team");
  return { ok: true };
}

export async function createResetLink(userId: number): Promise<Res> {
  const me = await currentUser(), t = await target(userId);
  if (!me || !t) return { ok: false, error: "Account not found." };
  if (!canManageUser(me, t)) return { ok: false, error: "You cannot reset this account." };
  if (!t.active) return { ok: false, error: "Turn the account on first." };
  const token = newToken();
  await tx(async (q) => {
    await q.run("UPDATE invites SET revoked_at = ? WHERE kind = 'reset' AND user_id = ? AND used_at IS NULL AND revoked_at IS NULL", [nowIso(), userId]);
    await q.run("INSERT INTO invites (token_hash, kind, user_id, created_by, created_at, expires_at) VALUES (?,?,?,?,?,?)",
      [sha256(token), "reset", userId, me.id, nowIso(), new Date(Date.now() + 864e5).toISOString()]);
  });
  await audit(me.id, "created password reset link", t.email);
  revalidatePath("/team");
  return { ok: true, link: `${await baseUrl()}/invite/${token}` };
}

/** Owner hands ownership to another person (the old owner becomes an Admin). The developer can also appoint an owner. */
export async function transferOwnership(fd: FormData): Promise<Res> {
  const me = await currentUser();
  if (!me || !can.transferOwnership(me)) return { ok: false, error: "Only the owner can transfer ownership." };
  const t = await target(Number(fd.get("userId")));
  if (!t || !t.active) return { ok: false, error: "Choose an active account." };
  if (t.role !== "admin" && t.role !== "team") return { ok: false, error: "Ownership can go to an Admin or Team member only." };
  const pw = await db.get<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", [me.id]);
  if (!pw || !verifyPassword(String(fd.get("password") || ""), pw.password_hash)) return { ok: false, error: "Your password is incorrect." };
  if (String(fd.get("confirm") || "").trim().toUpperCase() !== "TRANSFER") return { ok: false, error: "Type TRANSFER to confirm." };
  await tx(async (q) => {
    await q.run("UPDATE users SET role = 'admin' WHERE role = 'owner'");
    await q.run("UPDATE users SET role = 'owner' WHERE id = ?", [t.id]);
  });
  await audit(me.id, me.role === "developer" ? "appointed owner" : "transferred ownership", t.email);
  revalidatePath("/", "layout");
  return { ok: true, message: `${t.name} is now the owner.` };
}

export async function changeMyPassword(fd: FormData): Promise<Res> {
  const me = await currentUser();
  if (!me) return { ok: false, error: "Sign in again." };
  const row = await db.get<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", [me.id]);
  if (!row || !verifyPassword(String(fd.get("current") || ""), row.password_hash)) return { ok: false, error: "Your current password is incorrect." };
  const next = String(fd.get("next") || "");
  const problem = passwordProblem(next);
  if (problem) return { ok: false, error: problem };
  if (next !== String(fd.get("confirm") || "")) return { ok: false, error: "The two new passwords do not match." };
  const hash = hashPassword(next);
  await tx(async (q) => {
    await q.run("UPDATE users SET password_hash = ? WHERE id = ?", [hash, me.id]);
    await q.run("DELETE FROM sessions WHERE user_id = ? AND id != ?", [me.id, me.sessionId]);
  });
  await audit(me.id, "changed own password");
  return { ok: true, message: "Password changed. Other devices were signed out." };
}

export async function signOutOtherSessions(): Promise<Res> {
  const me = await currentUser();
  if (!me) return { ok: false, error: "Sign in again." };
  const n = await db.run("DELETE FROM sessions WHERE user_id = ? AND id != ?", [me.id, me.sessionId]);
  await audit(me.id, "signed out other devices", "", String(n));
  revalidatePath("/account");
  return { ok: true, message: `Signed out ${n} other device${n === 1 ? "" : "s"}.` };
}
