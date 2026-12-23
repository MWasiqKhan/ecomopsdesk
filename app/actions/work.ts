"use server";

import { revalidatePath } from "next/cache";
import { db, nowIso, tx, type Q } from "@/lib/db";
import { encrypt } from "@/lib/crypto";
import { currentUser } from "@/lib/auth";
import { can, type Who } from "@/lib/perm";
import { audit } from "@/lib/audit";
import { BRANDS, CLIENT_STATUS, DELIVERY, PLATFORMS, REFUND_STATUS, isModule } from "@/lib/config";
import { isDate, todayStr, toCents } from "@/lib/format";

export type Res = { ok: true; id?: number } | { ok: false; error: string };
const fail = (error: string): Res => ({ ok: false, error });
const str = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);
const validId = (id: number) => Number.isInteger(id) && id > 0;
const clientExists = async (id: number) => validId(id) && !!(await db.get("SELECT 1 FROM clients WHERE id = ?", [id]));
const done = (id?: number): Res => { revalidatePath("/", "layout"); return { ok: true, id }; };

function intField(fd: FormData, k: string): number | null | "bad" {
  const s = String(fd.get(k) ?? "").trim();
  if (s === "") return null;
  if (!/^\d{1,6}$/.test(s)) return "bad";
  return Number(s);
}
function workDate(v: FormDataEntryValue | null): string | null {
  const d = String(v ?? "");
  return isDate(d) && d <= todayStr() ? d : null;
}

// ---------------- clients ----------------
export async function saveClient(fd: FormData): Promise<Res> {
  const me = await currentUser();
  if (!me || !can.manageClients(me)) return fail("Only admins and account managers can add or edit clients.");
  const id = Number(fd.get("id")) || 0;
  const brand = str(fd, "brand"), platform = str(fd, "platform");
  if (!BRANDS.some((b) => b.id === brand)) return fail("Choose a brand.");
  if (!PLATFORMS.some((p) => p.id === platform)) return fail("Choose a platform.");
  const name = str(fd, "name", 80), store = str(fd, "store", 80);
  if (!name) return fail("Enter the client's name.");
  const email = str(fd, "email", 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("The account email is not valid.");
  const link = str(fd, "link", 300);
  if (link && !/^https?:\/\/\S+$/i.test(link)) return fail("The store link must start with https://");
  const reg = str(fd, "reg_date"), act = str(fd, "active_date");
  if (reg && !isDate(reg)) return fail("The registration date is not valid.");
  if (act && !isDate(act)) return fail("The active date is not valid.");
  const status = str(fd, "status");
  if (!(status in CLIENT_STATUS)) return fail("Choose a status.");
  const managerId = Number(fd.get("manager_id")) || null;
  if (managerId && !(await db.get("SELECT 1 FROM users WHERE id = ? AND active = 1", [managerId]))) return fail("Choose an active team member.");
  const cb = toCents(fd.get("client_budget")), kb = toCents(fd.get("company_budget"));
  if (cb === null) return fail("The client budget is not a valid amount.");
  if (kb === null) return fail("The company allocated budget is not a valid amount.");
  const vals = [brand, platform, name, store, email, encrypt(String(fd.get("password") ?? "").slice(0, 200)), link,
    str(fd, "vps_name", 60), str(fd, "vps_ip", 60), str(fd, "vps_location", 80), encrypt(str(fd, "vps_login", 120)),
    reg || null, act || null, status, managerId, cb, kb];
  if (id) {
    if (!(await clientExists(id))) return fail("This client no longer exists.");
    await db.run(`UPDATE clients SET brand=?, platform=?, name=?, store=?, email=?, password_enc=?, link=?, vps_name=?, vps_ip=?, vps_location=?, vps_login_enc=?,
      reg_date=?, active_date=?, status=?, manager_id=?, client_budget_cents=?, company_budget_cents=?, updated_at=? WHERE id=?`, [...vals, nowIso(), id]);
    await audit(me.id, "edited client", `${name} · ${store}`);
    return done(id);
  }
  const r = await db.get<{ id: number }>(`INSERT INTO clients (brand, platform, name, store, email, password_enc, link, vps_name, vps_ip, vps_location, vps_login_enc,
    reg_date, active_date, status, manager_id, client_budget_cents, company_budget_cents, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`,
    [...vals, me.id, nowIso(), nowIso()]);
  await audit(me.id, "added client", `${name} · ${store}`);
  return done(r!.id);
}

export async function deleteClient(id: number, typed: string): Promise<Res> {
  const me = await currentUser();
  if (!me || !can.deleteClients(me)) return fail("Only admins can delete clients.");
  const c = validId(id) ? await db.get<{ name: string; store: string }>("SELECT name, store FROM clients WHERE id = ?", [id]) : null;
  if (!c) return fail("This client no longer exists.");
  const word = c.store || c.name;
  if (typed.trim().toLowerCase() !== word.toLowerCase()) return fail(`Type "${word}" to confirm.`);
  await db.run("DELETE FROM clients WHERE id = ?", [id]);
  await audit(me.id, "deleted client", `${c.name} · ${c.store}`);
  return done();
}

// ---------------- daily work ----------------
const detailCount = async (q: Q, clientId: number, date: string) =>
  (await q.get<{ n: number }>("SELECT COUNT(*)::int AS n FROM orders WHERE client_id = ? AND date = ?", [clientId, date]))?.n ?? 0;

export async function saveDay(fd: FormData): Promise<Res> {
  const me = await currentUser();
  if (!me) return fail("Sign in again.");
  const clientId = Number(fd.get("client_id")), module = str(fd, "module"), date = workDate(fd.get("date"));
  if (!(await clientExists(clientId))) return fail("This client no longer exists.");
  if (!isModule(module)) return fail("Unknown section.");
  if (!date) return fail("You can only fill in today or a past day.");
  const note = str(fd, "note", 2000);
  let count: number | null = null, received: number | null = null, fulfilled: number | null = null;
  if (module === "listings" || module === "replies") {
    const c = intField(fd, "count");
    if (c === "bad") return fail("Enter a whole number.");
    count = c ?? 0;
  }
  if (module === "orders") {
    const r = intField(fd, "received"), f = intField(fd, "fulfilled");
    if (r === "bad" || f === "bad") return fail("Received and fulfilled must be whole numbers.");
    received = r ?? 0; fulfilled = f ?? 0;
    const details = await detailCount(db, clientId, date);
    if (fulfilled < details) return fail(`This day already has ${details} fulfilled order${details > 1 ? "s" : ""} with details. Fulfilled cannot be lower than that.`);
  }
  await db.run(`INSERT INTO day_entries (client_id, module, date, count, received, fulfilled, note, updated_by, updated_at) VALUES (?,?,?,?,?,?,?,?,?)
    ON CONFLICT (client_id, module, date) DO UPDATE SET count = EXCLUDED.count, received = EXCLUDED.received, fulfilled = EXCLUDED.fulfilled,
      note = EXCLUDED.note, updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at`,
    [clientId, module, date, count, received, fulfilled, note, me.id, nowIso()]);
  return done();
}

export async function clearDay(clientId: number, module: string, date: string): Promise<Res> {
  const me = await currentUser();
  if (!me || !can.moderate(me)) return fail("Only admins can clear a day.");
  await db.run("DELETE FROM day_entries WHERE client_id = ? AND module = ? AND date = ?", [clientId, module, date]);
  await audit(me.id, "cleared day", `client ${clientId}`, `${module} ${date}`);
  return done();
}

/** After an order is added, make sure the day's fulfilled number covers every detailed order. */
async function syncFulfilled(q: Q, clientId: number, date: string, userId: number) {
  const n = await detailCount(q, clientId, date);
  await q.run(`INSERT INTO day_entries (client_id, module, date, received, fulfilled, updated_by, updated_at) VALUES (?, 'orders', ?, ?, ?, ?, ?)
    ON CONFLICT (client_id, module, date) DO UPDATE SET
      fulfilled = GREATEST(COALESCE(day_entries.fulfilled, 0), EXCLUDED.fulfilled),
      received = GREATEST(COALESCE(day_entries.received, 0), EXCLUDED.received),
      updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at`,
    [clientId, date, n, n, userId, nowIso()]);
}

export async function saveOrder(fd: FormData): Promise<Res> {
  const me = await currentUser();
  if (!me) return fail("Sign in again.");
  const id = Number(fd.get("id")) || 0, clientId = Number(fd.get("client_id")), date = workDate(fd.get("date"));
  if (!(await clientExists(clientId))) return fail("This client no longer exists.");
  if (!date) return fail("You can only fill in today or a past day.");
  const orderNo = str(fd, "order_no", 60);
  if (!orderNo) return fail("Enter the order number.");
  const exp = toCents(fd.get("expense")), cc = toCents(fd.get("client_cost")), pl = toCents(fd.get("platform"));
  if (exp === null || cc === null || pl === null) return fail("Amounts must be numbers like 24.99");
  const status = str(fd, "status");
  if (status && !(DELIVERY as readonly string[]).includes(status)) return fail("Choose a delivery status.");
  const card = str(fd, "card", 40);
  if (/\d{7,}/.test(card.replace(/[\s-]/g, ""))) return fail("Save only the card name and last 4 digits, never the full card number.");
  const vals = [orderNo, exp, cc, pl, str(fd, "tracking", 80), status, str(fd, "source", 60), card, str(fd, "remark", 300)];
  try {
    const newId = await tx(async (q) => {
      if (id) {
        // An order without a date (imported from a sheet) gets the date chosen in the form.
        const was = await q.get<{ date: string | null }>("SELECT date FROM orders WHERE id = ? AND client_id = ?", [id, clientId]);
        if (!was) throw new Error("gone");
        await q.run(`UPDATE orders SET order_no=?, expense_cents=?, client_cost_cents=?, platform_cents=?, tracking=?, status=?, source=?, card=?, remark=?, updated_by=?, updated_at=?, date=COALESCE(date, ?)
          WHERE id=? AND client_id=?`, [...vals, me.id, nowIso(), date, id, clientId]);
        if (was.date === null) await syncFulfilled(q, clientId, date, me.id);
        return id;
      }
      const r = await q.get<{ id: number }>(`INSERT INTO orders (client_id, date, order_no, expense_cents, client_cost_cents, platform_cents, tracking, status, source, card, remark, created_by, created_at, updated_by, updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id`, [clientId, date, ...vals, me.id, nowIso(), me.id, nowIso()]);
      await syncFulfilled(q, clientId, date, me.id);
      return r!.id;
    });
    return done(newId);
  } catch {
    return fail("This order no longer exists. Close the panel and try again.");
  }
}

/** The person who added a row, or any admin, may delete it. */
async function ownerOrMod(table: "orders" | "refunds" | "remarks", id: number, me: Who) {
  if (!validId(id)) return "missing";
  const r = await db.get<{ by: number | null }>(`SELECT created_by AS by FROM ${table} WHERE id = ?`, [id]);
  if (!r) return "missing";
  return r.by === me.id || can.moderate(me) ? "ok" : "denied";
}

export async function deleteOrder(id: number): Promise<Res> {
  const me = await currentUser();
  if (!me) return fail("Sign in again.");
  const chk = await ownerOrMod("orders", id, me);
  if (chk === "missing") return fail("This order was already deleted.");
  if (chk === "denied") return fail("Only the person who added this order or an admin can delete it.");
  const o = await db.get<{ client_id: number; date: string; order_no: string }>("DELETE FROM orders WHERE id = ? RETURNING client_id, date, order_no", [id]);
  if (o) await audit(me.id, "deleted order", `client ${o.client_id}`, `#${o.order_no} ${o.date}`);
  return done();
}

export async function saveRefund(fd: FormData): Promise<Res> {
  const me = await currentUser();
  if (!me) return fail("Sign in again.");
  const id = Number(fd.get("id")) || 0, clientId = Number(fd.get("client_id")), date = workDate(fd.get("date"));
  if (!(await clientExists(clientId))) return fail("This client no longer exists.");
  if (!date) return fail("You can only fill in today or a past day.");
  const orderNo = str(fd, "order_no", 60);
  if (!orderNo) return fail("Enter the order number.");
  const amt = toCents(fd.get("amount"));
  if (amt === null) return fail("The refund amount must be a number like 24.99");
  const status = str(fd, "status");
  if (!(REFUND_STATUS as readonly string[]).includes(status)) return fail("Choose a refund status.");
  if (id) {
    const n = await db.run("UPDATE refunds SET order_no=?, amount_cents=?, reason=?, status=?, updated_by=?, updated_at=? WHERE id=? AND client_id=?",
      [orderNo, amt, str(fd, "reason", 200), status, me.id, nowIso(), id, clientId]);
    if (!n) return fail("This refund no longer exists.");
    return done(id);
  }
  const r = await db.get<{ id: number }>("INSERT INTO refunds (client_id, date, order_no, amount_cents, reason, status, created_by, created_at, updated_by, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?) RETURNING id",
    [clientId, date, orderNo, amt, str(fd, "reason", 200), status, me.id, nowIso(), me.id, nowIso()]);
  return done(r!.id);
}

export async function deleteRefund(id: number): Promise<Res> {
  const me = await currentUser();
  if (!me) return fail("Sign in again.");
  const chk = await ownerOrMod("refunds", id, me);
  if (chk === "missing") return fail("This refund was already deleted.");
  if (chk === "denied") return fail("Only the person who added this refund or an admin can delete it.");
  await db.run("DELETE FROM refunds WHERE id = ?", [id]);
  await audit(me.id, "deleted refund", String(id));
  return done();
}

export async function addRemark(fd: FormData): Promise<Res> {
  const me = await currentUser();
  if (!me) return fail("Sign in again.");
  const clientId = Number(fd.get("client_id")), date = String(fd.get("date") || "");
  if (!(await clientExists(clientId))) return fail("This client no longer exists.");
  if (!isDate(date)) return fail("Choose a date.");
  const text = str(fd, "text", 2000);
  if (!text) return fail("Write the remark first.");
  await db.run("INSERT INTO remarks (client_id, date, text, created_by, created_at) VALUES (?,?,?,?,?)", [clientId, date, text, me.id, nowIso()]);
  return done();
}

export async function deleteRemark(id: number): Promise<Res> {
  const me = await currentUser();
  if (!me) return fail("Sign in again.");
  const chk = await ownerOrMod("remarks", id, me);
  if (chk === "missing") return fail("This remark was already deleted.");
  if (chk === "denied") return fail("Only the person who wrote this remark or an admin can delete it.");
  await db.run("DELETE FROM remarks WHERE id = ?", [id]);
  return done();
}
