// One description of a report, used for the on-screen preview and for the PDF.
import { figures, getClient, orders, refunds, remarks, dayEntries } from "./data";
import { can, type Who } from "./perm";
import { CLIENT_STATUS, brandOf, platformOf } from "./config";
import { addMonths, daysInMonth, fmtDate, fmtStamp, isMonth, money, monthName, todayStr } from "./format";

export type ReportKind = "company" | "client";
export type Section =
  | { title: string; kv: [string, string, boolean?][] }
  | { title: string; stats: [string, string][] }
  | { title: string; table: { head: string[]; num?: number[]; rows: string[][]; foot?: string[] | null } };
export type Report = { kind: ReportKind; title: string; brand: string; brandName: string; client: string; store: string; platform: string; period: string; made: string; by: string; sections: Section[]; footer: string };

export function periodOptions() {
  const m = todayStr().slice(0, 7);
  return [0, -1, -2, -3, -4, -5].map((n) => { const v = addMonths(m, n); return { value: v, label: monthName(v) }; }).concat({ value: "all", label: "All time" });
}
export function periodRange(p: string): { from: string; to: string; label: string } | null {
  if (p === "all") return { from: "0000-01-01", to: "9999-12-31", label: "All time" };
  if (!isMonth(p)) return null;
  return { from: `${p}-01`, to: `${p}-${String(daysInMonth(p)).padStart(2, "0")}`, label: monthName(p) };
}

export async function buildReport(clientId: number, kind: ReportKind, period: string, who: Who & { name: string }): Promise<Report | null> {
  const c = await getClient(clientId, who);
  const range = periodRange(period);
  if (!c || !range || (kind !== "company" && kind !== "client")) return null;
  const { from, to } = range;
  const f = await figures(c.id, from, to);
  const hidden = "Hidden (admins only)";
  const pw = can.seeSecrets(who) ? c.password || "—" : hidden;
  const ords = await orders(c.id, from, to);
  const base: [string, string][] = [["Client", c.name], ["Store", c.store || "—"], ["Brand / platform", `${brandOf(c.brand)?.name} / ${platformOf(c.platform)?.name}`], ["Account email", c.email || "—"], ["Account password", pw], ["Store link", c.link || "—"]];
  const S: Section[] = [];
  if (kind === "company") {
    S.push({ title: "Client details", kv: [...base, ["Status", CLIENT_STATUS[c.status]], ["Handled by", c.manager_name || "—"], ["Account registered", fmtDate(c.reg_date)], ["Account active", c.active_date ? fmtDate(c.active_date) : "Not active yet"],
      ["VPS", [c.vps_name, c.vps_ip, c.vps_location].filter(Boolean).join(" · ") || "—"], ["VPS login", can.seeSecrets(who) ? c.vps_login || "—" : hidden]] });
    S.push({ title: "Budget", kv: [["Client budget", money(c.client_budget_cents)], ["Company allocated budget (inventory)", money(c.company_budget_cents)], ["Company expense", money(f.expense_cents)], ["Remaining budget", money(c.company_budget_cents - f.expense_cents), true]] });
    S.push({ title: "Summary", stats: [["Listings added", String(f.listings)], ["Orders received", String(f.received)], ["Orders fulfilled", String(f.fulfilled)], ["Orders remaining", String(f.remaining)], ["Buyers replied", String(f.replies)], ["Refunds", `${f.refunds} · ${money(f.refund_cents)}`]] });
    S.push({ title: "Fulfilled orders", table: { head: ["Date", "Order #", "Company expense", "Tracking number", "Delivery status", "Order source", "Order card", "Remarks"], num: [2],
      rows: ords.map((o) => [fmtDate(o.date), o.order_no, money(o.expense_cents), o.tracking || "—", o.status, o.source || "—", o.card || "—", o.remark]),
      foot: ords.length ? ["Total", `${ords.length} orders`, money(f.expense_cents), "", "", "", "", ""] : null } });
    const [le, oe, re] = await Promise.all([dayEntries(c.id, "listings", from, to), dayEntries(c.id, "orders", from, to), dayEntries(c.id, "replies", from, to)]);
    const L = new Map(le.map((e) => [e.date, e])), O = new Map(oe.map((e) => [e.date, e])), R = new Map(re.map((e) => [e.date, e]));
    const days = [...new Set([...L.keys(), ...O.keys(), ...R.keys()])].sort();
    const dash = (v: number | null | undefined) => (v == null ? "—" : String(v));
    S.push({ title: "Daily work", table: { head: ["Date", "Listings added", "Orders received", "Fulfilled", "Remaining", "Buyers replied"], num: [1, 2, 3, 4, 5],
      rows: days.map((d) => { const o = O.get(d); return [fmtDate(d), dash(L.get(d)?.count), dash(o?.received), dash(o?.fulfilled), o ? String(Math.max(0, (o.received ?? 0) - (o.fulfilled ?? 0))) : "—", dash(R.get(d)?.count)]; }),
      foot: days.length ? ["Total", String(f.listings), String(f.received), String(f.fulfilled), String(f.remaining), String(f.replies)] : null } });
    const rf = await refunds(c.id, from, to);
    S.push({ title: "Refunds", table: { head: ["Date", "Order #", "Amount", "Reason", "Status"], num: [2], rows: rf.map((r) => [fmtDate(r.date), r.order_no, money(r.amount_cents), r.reason || "—", r.status]), foot: rf.length ? ["Total", `${rf.length} refunds`, money(f.refund_cents), "", ""] : null } });
    const notes = (await remarks(c.id, from, to)).reverse();
    S.push({ title: "Remarks", table: { head: ["Date", "Remark", "Added by"], rows: notes.map((n) => [fmtDate(n.date), n.text, n.created_by_name || "—"]) } });
  } else {
    S.push({ title: "Client details", kv: [...base, ["Client budget", money(c.client_budget_cents), true]] });
    S.push({ title: "Summary", stats: [["Products listed", String(f.listings)], ["Orders fulfilled", String(f.fulfilled)], ["Total client cost", money(f.client_cost_cents)], ["Total platform amount", money(f.platform_cents)], ["Total profit", money(f.profit_cents)]] });
    S.push({ title: "Orders", table: { head: ["Date", "Order #", "Client cost", "Platform amount", "Delivery status", "Profit", "Remarks"], num: [2, 3, 5],
      rows: ords.map((o) => [fmtDate(o.date), o.order_no, money(o.client_cost_cents), money(o.platform_cents), o.status, money(o.platform_cents - o.client_cost_cents), o.remark]),
      foot: ords.length ? ["Total", `${ords.length} orders`, money(f.client_cost_cents), money(f.platform_cents), "", money(f.profit_cents), ""] : null } });
  }
  const bn = brandOf(c.brand)?.name || "";
  return {
    kind, title: kind === "company" ? "Company Report" : "Client Report", brand: c.brand, brandName: bn, client: c.name, store: c.store, platform: platformOf(c.platform)?.name || "",
    period: range.label, made: fmtStamp(new Date().toISOString()), by: who.name, sections: S,
    footer: kind === "company" ? "Internal document. Contains account passwords and company costs." : `Prepared for the client by ${bn}.`,
  };
}
