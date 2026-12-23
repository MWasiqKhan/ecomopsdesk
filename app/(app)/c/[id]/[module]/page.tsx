import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { dayEntries, figures, getClient, orders, refunds, undatedOrders } from "@/lib/data";
import { can } from "@/lib/perm";
import { MODULES, brandOf, clientLabel, isModule, platformOf } from "@/lib/config";
import { addMonths, daysInMonth, isMonth, money, monthName, todayStr } from "@/lib/format";
import { Crumbs } from "@/components/ui";
import { CalendarView, UndatedOrders } from "./calendar";

export async function generateMetadata({ params }: PageProps<"/c/[id]/[module]">): Promise<Metadata> {
  const p = await params;
  return { title: isModule(p.module) ? MODULES[p.module].name : "Calendar" };
}

export default async function CalendarPage({ params, searchParams }: PageProps<"/c/[id]/[module]">) {
  const user = await requireUser();
  const p = await params, sp = await searchParams;
  if (!isModule(p.module)) notFound();
  const c = await getClient(Number(p.id), user);
  if (!c) notFound();
  const mod = p.module, today = todayStr(), cur = today.slice(0, 7);
  const month = isMonth(sp.m) ? sp.m : cur;
  const from = `${month}-01`, to = `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
  const [f, entries, ords, refs, undated] = await Promise.all([
    figures(c.id, from, to), dayEntries(c.id, mod, from, to),
    mod === "orders" ? orders(c.id, from, to) : Promise.resolve([]),
    mod === "refunds" ? refunds(c.id, from, to) : Promise.resolve([]),
    mod === "orders" ? undatedOrders(c.id) : Promise.resolve([]),
  ]);
  const b = brandOf(c.brand)!, pl = platformOf(c.platform)!;

  const t = (l: string, v: string | number, tone?: string) => <div className={`kpi ${tone ? "kpi--" + tone : ""}`} key={l}><small>{l}</small><b>{v}</b></div>;
  const totals = mod === "orders"
    ? [t("Received", f.received), t("Fulfilled", f.fulfilled, "good"), t("Remaining", f.remaining, f.remaining ? "warn" : ""), t("Company expense", money(f.expense_cents)), t("Client cost", money(f.client_cost_cents)), t("Platform amount", money(f.platform_cents)), t("Profit", money(f.profit_cents), f.profit_cents < 0 ? "bad" : "good")]
    : mod === "listings" ? [t("Listings added", f.listings), t("Days worked", f.days_worked), t("Daily average", f.days_worked ? (f.listings / f.days_worked).toFixed(1) : "0")]
    : mod === "replies" ? [t("Buyers replied", f.replies)]
    : [t("Refunds", f.refunds), t("Refunded value", money(f.refund_cents), f.refund_cents ? "bad" : ""), t("Still open", f.open_refunds, f.open_refunds ? "warn" : "")];

  return (
    <>
      <Crumbs items={[{ href: "/", label: "Dashboard" }, { href: `/b/${b.id}`, label: b.name }, { href: `/b/${b.id}/${pl.id}`, label: pl.name }, { href: `/c/${c.id}`, label: c.name }, { label: MODULES[mod].name }]} />
      <div className="head">
        <div><span className="eyebrow">{clientLabel(c)}</span><h1>{MODULES[mod].name}</h1></div>
        <div className="mnav">
          <Link href={`?m=${addMonths(month, -1)}`} aria-label="Previous month">‹</Link>
          <b>{monthName(month)}</b>
          {month < cur ? <Link href={`?m=${addMonths(month, 1)}`} aria-label="Next month">›</Link> : <span style={{ padding: "5px 11px", color: "var(--line)" }}>›</span>}
        </div>
        {month !== cur && <Link className="btn" href="?">This month</Link>}
      </div>
      <div className="kpis">{totals}</div>
      <CalendarView
        clientId={c.id} clientName={c.name} module={mod} month={month} today={today}
        entries={entries}
        orders={ords}
        refunds={refs}
        moderator={can.moderate(user)}
      />
      {undated.length > 0 && <div style={{ marginTop: 18 }}><UndatedOrders clientId={c.id} orders={undated} today={today} /></div>}
    </>
  );
}
