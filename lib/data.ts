// Read queries. Secrets are decrypted only for people allowed to see them.
// Every count and sum is cast to ::int so Postgres returns plain numbers.
import { db } from "./db";
import { decrypt } from "./crypto";
import { can, type Who } from "./perm";
import type { ModuleId, Role } from "./config";
import { addDays, todayStr } from "./format";

export type ClientRow = {
  id: number; brand: string; platform: string; name: string; store: string; email: string; link: string;
  vps_name: string; vps_ip: string; vps_location: string; reg_date: string | null; active_date: string | null;
  status: "active" | "pending" | "paused"; manager_id: number | null; manager_name: string | null;
  client_budget_cents: number; company_budget_cents: number; created_at: string; updated_at: string;
};
export type ClientFull = ClientRow & { password: string | null; vps_login: string | null };

const CLIENT_COLS = `c.id, c.brand, c.platform, c.name, c.store, c.email, c.link, c.vps_name, c.vps_ip, c.vps_location,
  c.reg_date, c.active_date, c.status, c.manager_id, m.name AS manager_name, c.client_budget_cents, c.company_budget_cents, c.created_at, c.updated_at`;

export async function getClient(id: number, who: Who): Promise<ClientFull | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const r = await db.get<ClientRow & { password_enc: string; vps_login_enc: string }>(`SELECT ${CLIENT_COLS}, c.password_enc, c.vps_login_enc FROM clients c LEFT JOIN users m ON m.id = c.manager_id WHERE c.id = ?`, [id]);
  if (!r) return null;
  const { password_enc, vps_login_enc, ...rest } = r;
  const show = can.seeSecrets(who);
  const safe = (v: string) => { try { return decrypt(v); } catch { return "(cannot be decrypted: check OPS_SECRET_KEY)"; } };
  return { ...rest, password: show ? safe(password_enc) : null, vps_login: show ? safe(vps_login_enc) : null };
}

export type ClientStat = ClientRow & { pending: number; open_refunds: number; last_update: string | null; month_orders: number; order_count: number; cost_cents: number };

/** Clients with their live numbers. Filter by brand and platform, or pass nothing for all. */
export async function clientStats(filter: { brand?: string; platform?: string } = {}): Promise<ClientStat[]> {
  const month = todayStr().slice(0, 7);
  const where: string[] = [], args: unknown[] = [month + "-%"];
  if (filter.brand) { where.push("c.brand = ?"); args.push(filter.brand); }
  if (filter.platform) { where.push("c.platform = ?"); args.push(filter.platform); }
  return db.all<ClientStat>(`
    SELECT ${CLIENT_COLS},
      (SELECT COALESCE(SUM(GREATEST(COALESCE(received,0) - COALESCE(fulfilled,0), 0)),0)::int FROM day_entries WHERE client_id = c.id AND module = 'orders') AS pending,
      (SELECT COUNT(*)::int FROM refunds WHERE client_id = c.id AND status IN ('Requested','Approved')) AS open_refunds,
      (SELECT MAX(date) FROM day_entries WHERE client_id = c.id) AS last_update,
      (SELECT COALESCE(SUM(received),0)::int FROM day_entries WHERE client_id = c.id AND module = 'orders' AND date LIKE ?) AS month_orders,
      (SELECT COUNT(*)::int FROM orders WHERE client_id = c.id) AS order_count,
      (SELECT COALESCE(SUM(expense_cents),0)::int FROM orders WHERE client_id = c.id) AS cost_cents
    FROM clients c LEFT JOIN users m ON m.id = c.manager_id
    ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY lower(c.name)`, args);
}

export type Figures = {
  listings: number; received: number; fulfilled: number; remaining: number; replies: number;
  refunds: number; refund_cents: number; open_refunds: number;
  expense_cents: number; client_cost_cents: number; platform_cents: number; profit_cents: number; order_rows: number; days_worked: number;
};

const allTime = (from: string, to: string) => from <= "0000-01-01" && to >= "9999-12-31";

/** Totals for one client between two dates (inclusive). All-time totals also count orders that have no date yet. */
export async function figures(clientId: number, from = "0000-01-01", to = "9999-12-31"): Promise<Figures> {
  const [e, o, r] = await Promise.all([
    db.get<Record<string, number>>(`SELECT
        COALESCE(SUM(CASE WHEN module='listings' THEN count END),0)::int AS listings,
        COALESCE(SUM(CASE WHEN module='orders' THEN received END),0)::int AS received,
        COALESCE(SUM(CASE WHEN module='orders' THEN fulfilled END),0)::int AS fulfilled,
        COALESCE(SUM(CASE WHEN module='orders' THEN GREATEST(COALESCE(received,0)-COALESCE(fulfilled,0),0) END),0)::int AS remaining,
        COALESCE(SUM(CASE WHEN module='replies' THEN count END),0)::int AS replies,
        COUNT(DISTINCT CASE WHEN module IN ('listings','orders','replies') THEN date END)::int AS days_worked
      FROM day_entries WHERE client_id = ? AND date BETWEEN ? AND ?`, [clientId, from, to]),
    db.get<Record<string, number>>(`SELECT COUNT(*)::int AS order_rows, COALESCE(SUM(expense_cents),0)::int AS expense_cents, COALESCE(SUM(client_cost_cents),0)::int AS client_cost_cents,
        COALESCE(SUM(platform_cents),0)::int AS platform_cents FROM orders WHERE client_id = ? AND (date BETWEEN ? AND ? OR (date IS NULL AND ?))`, [clientId, from, to, allTime(from, to)]),
    db.get<Record<string, number>>(`SELECT COUNT(*)::int AS refunds, COALESCE(SUM(amount_cents),0)::int AS refund_cents,
        COALESCE(SUM(CASE WHEN status IN ('Requested','Approved') THEN 1 ELSE 0 END),0)::int AS open_refunds FROM refunds WHERE client_id = ? AND date BETWEEN ? AND ?`, [clientId, from, to]),
  ]);
  return { ...e, ...o, ...r, profit_cents: (o?.platform_cents ?? 0) - (o?.client_cost_cents ?? 0) } as Figures;
}

export type DayEntry = { date: string; count: number | null; received: number | null; fulfilled: number | null; note: string; updated_by_name: string | null; updated_at: string };
export const dayEntries = (clientId: number, module: ModuleId, from: string, to: string) =>
  db.all<DayEntry>(`SELECT e.date, e.count, e.received, e.fulfilled, e.note, u.name AS updated_by_name, e.updated_at
    FROM day_entries e LEFT JOIN users u ON u.id = e.updated_by WHERE e.client_id = ? AND e.module = ? AND e.date BETWEEN ? AND ? ORDER BY e.date`, [clientId, module, from, to]);

export type OrderRow = { id: number; date: string | null; order_no: string; expense_cents: number; client_cost_cents: number; platform_cents: number; tracking: string; status: string; source: string; card: string; remark: string; updated_by_name: string | null };
export const orders = (clientId: number, from: string, to: string) =>
  db.all<OrderRow>(`SELECT o.id, o.date, o.order_no, o.expense_cents, o.client_cost_cents, o.platform_cents, o.tracking, o.status, o.source, o.card, o.remark, u.name AS updated_by_name
    FROM orders o LEFT JOIN users u ON u.id = o.updated_by WHERE o.client_id = ? AND (o.date BETWEEN ? AND ? OR (o.date IS NULL AND ?)) ORDER BY o.date NULLS LAST, o.id`, [clientId, from, to, allTime(from, to)]);

/** Orders saved without a date (for example imported from a sheet). They count in all-time totals only. */
export const undatedOrders = (clientId: number) =>
  db.all<OrderRow>(`SELECT o.id, o.date, o.order_no, o.expense_cents, o.client_cost_cents, o.platform_cents, o.tracking, o.status, o.source, o.card, o.remark, u.name AS updated_by_name
    FROM orders o LEFT JOIN users u ON u.id = o.updated_by WHERE o.client_id = ? AND o.date IS NULL ORDER BY o.id`, [clientId]);

export type RefundRow = { id: number; date: string; order_no: string; amount_cents: number; reason: string; status: string; updated_by_name: string | null };
export const refunds = (clientId: number, from: string, to: string) =>
  db.all<RefundRow>(`SELECT r.id, r.date, r.order_no, r.amount_cents, r.reason, r.status, u.name AS updated_by_name
    FROM refunds r LEFT JOIN users u ON u.id = r.updated_by WHERE r.client_id = ? AND r.date BETWEEN ? AND ? ORDER BY r.date, r.id`, [clientId, from, to]);

export type RemarkRow = { id: number; date: string; text: string; created_by: number | null; created_by_name: string | null; created_at: string };
export const remarks = (clientId: number, from = "0000-01-01", to = "9999-12-31") =>
  db.all<RemarkRow>(`SELECT r.id, r.date, r.text, r.created_by, u.name AS created_by_name, r.created_at FROM remarks r LEFT JOIN users u ON u.id = r.created_by
    WHERE r.client_id = ? AND r.date BETWEEN ? AND ? ORDER BY r.date DESC, r.id DESC`, [clientId, from, to]);

/** Per-day series for the small charts on the client page. */
export async function dailySeries(clientId: number, module: ModuleId, month: string): Promise<Record<string, number>> {
  const rows = module === "refunds"
    ? await db.all<{ date: string; v: number }>(`SELECT date, COUNT(*)::int AS v FROM refunds WHERE client_id = ? AND date LIKE ? GROUP BY date`, [clientId, month + "-%"])
    : await db.all<{ date: string; v: number }>(`SELECT date, ${module === "orders" ? "COALESCE(received,0)" : "COALESCE(count,0)"} AS v FROM day_entries WHERE client_id = ? AND module = ? AND date LIKE ?`, [clientId, module, month + "-%"]);
  return Object.fromEntries(rows.map((r) => [r.date, r.v]));
}

export async function lastUpdates(clientId: number): Promise<Record<ModuleId, { date: string; by: string | null } | null>> {
  const out = { listings: null, orders: null, replies: null, refunds: null } as Record<ModuleId, { date: string; by: string | null } | null>;
  const rows = await db.all<{ module: ModuleId; date: string; by: string | null }>(`SELECT e.module, e.date, u.name AS by FROM day_entries e LEFT JOIN users u ON u.id = e.updated_by
    WHERE e.client_id = ? AND e.date = (SELECT MAX(date) FROM day_entries x WHERE x.client_id = e.client_id AND x.module = e.module)`, [clientId]);
  for (const r of rows) out[r.module] = { date: r.date, by: r.by };
  const rf = await db.get<{ date: string; by: string | null }>(`SELECT r.date, u.name AS by FROM refunds r LEFT JOIN users u ON u.id = r.updated_by WHERE r.client_id = ? ORDER BY r.date DESC, r.id DESC LIMIT 1`, [clientId]);
  if (rf && (!out.refunds || rf.date > out.refunds.date)) out.refunds = rf;
  return out;
}

export type Attention = { client: ClientStat; level: "bad" | "warn" | "info"; text: string; weight: number };
export function attention(all: ClientStat[], limit = 10): Attention[] {
  const y = addDays(todayStr(), -1), list: Attention[] = [];
  for (const c of all) {
    if (c.status !== "active") continue;
    if (c.open_refunds) list.push({ client: c, level: "bad", weight: 100 + c.open_refunds, text: `${c.open_refunds} refund${c.open_refunds > 1 ? "s" : ""} still open` });
    if (c.pending >= 3) list.push({ client: c, level: "warn", weight: 50 + c.pending, text: `${c.pending} orders waiting to be fulfilled` });
    if (!c.last_update || c.last_update < y) list.push({ client: c, level: "info", weight: 10, text: c.last_update ? `No update since ${c.last_update}` : "No updates yet" });
  }
  return list.sort((a, b) => b.weight - a.weight).slice(0, limit);
}

export type UserRow = { id: number; name: string; email: string; role: Role; active: number; created_at: string; last_login_at: string | null; invited_by_name: string | null };
export const users = () =>
  db.all<UserRow>(`SELECT u.id, u.name, u.email, u.role, u.active, u.created_at, u.last_login_at, i.name AS invited_by_name FROM users u LEFT JOIN users i ON i.id = u.invited_by
    ORDER BY CASE u.role WHEN 'developer' THEN 0 WHEN 'owner' THEN 1 WHEN 'admin' THEN 2 WHEN 'manager' THEN 3 ELSE 4 END, lower(u.name)`);
export const activeUsers = () => db.all<{ id: number; name: string; role: Role }>(`SELECT id, name, role FROM users WHERE active = 1 AND role != 'developer' ORDER BY lower(name)`);
