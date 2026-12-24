import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { activeUsers, dailySeries, figures, getClient, lastUpdates, remarks, undatedOrders, orders } from "@/lib/data";
import { can } from "@/lib/perm";
import { MODULES, MODULE_IDS, brandOf, clientLabel, platformOf, type ModuleId } from "@/lib/config";
import { addDays, daysBetween, daysInMonth, fmtDate, money, monthName, todayStr } from "@/lib/format";
import { Crumbs, Icon, Spark, StatusChip } from "@/components/ui";
import { CopyButton, Secret } from "@/components/copy";
import { ClientFormButton, DeleteClientButton } from "@/components/client-form";
import { Remarks } from "./remarks";
import { ReportButton } from "./report";

export async function generateMetadata({ params }: PageProps<"/c/[id]">): Promise<Metadata> {
  const u = await requireUser();
  const c = await getClient(Number((await params).id), u);
  return { title: c ? clientLabel(c) : "Client" };
}

export default async function ClientPage({ params }: PageProps<"/c/[id]">) {
  const user = await requireUser();
  const c = await getClient(Number((await params).id), user);
  if (!c) notFound();
  const b = brandOf(c.brand)!, p = platformOf(c.platform)!;
  const today = todayStr(), month = today.slice(0, 7), y = addDays(today, -1);
  const [f, all, last, team, notes, series, undated] = await Promise.all([
    figures(c.id, `${month}-01`, `${month}-31`), figures(c.id), lastUpdates(c.id), activeUsers(), remarks(c.id),
    Promise.all(MODULE_IDS.map((k) => dailySeries(c.id, k, month))),
    undatedOrders(c.id),
  ]);
  const allOrders = await orders(c.id, "0000-01-01", "9999-12-31");
  const left = c.company_budget_cents - all.expense_cents;
  const used = c.company_budget_cents ? (all.expense_cents / c.company_budget_cents) * 100 : 0;
  const admin = can.manageClients(user);
  const lastDay = Number(today.slice(8));

  const n = (v: string | number, l: string, color?: string) => <div><b style={color ? { color } : undefined}>{v}</b><small>{l}</small></div>;
  const row = (k: ModuleId, nums: ReactNode) => {
    const s = series[MODULE_IDS.indexOf(k)];
    const values = Array.from({ length: lastDay }, (_, i) => s[`${month}-${String(i + 1).padStart(2, "0")}`] ?? 0);
    const lu = last[k];
    return (
      <Link href={`/c/${c.id}/${k}`} className="wrow">
        <span className="wrow__i"><Icon name={k} /></span>
        <span className="wrow__t"><strong>{MODULES[k].name}</strong><span>{lu ? `Last update ${lu.date === today ? "today" : lu.date === y ? "yesterday" : fmtDate(lu.date)}${lu.by ? ` by ${lu.by}` : ""}` : "No updates yet"}</span></span>
        <span className="wrow__mid"><span className="wrow__n">{nums}</span><Spark values={values} days={daysInMonth(month)} /></span>
        <span className="go">Open calendar →</span>
      </Link>
    );
  };

  return (
    <>
      <Crumbs items={[{ href: "/", label: "Dashboard" }, { href: `/b/${b.id}`, label: b.name }, { href: `/b/${b.id}/${p.id}`, label: p.name }, { label: c.name }]} />
      <div className="head">
        <div>
          <span className="eyebrow">{b.name} · {p.name}</span>
          <h1>{c.name}</h1>
          <div className="head__sub">{c.store && <span>{c.store}</span>}<StatusChip s={c.status} /><span>Handled by {c.manager_name || "nobody yet"}</span></div>
        </div>
        <ReportButton clientId={c.id} name={c.name} store={c.store} />
        {admin && <ClientFormButton brand={c.brand} platform={c.platform} users={team} client={c} label="Edit details" />}
        {can.deleteClients(user) && <DeleteClientButton id={c.id} store={c.store || c.name} back={`/b/${b.id}/${p.id}`} />}
      </div>

      <div className="stack">
        <div className="grid2">
          <section className="panel">
            <div className="panel__h"><h2>Account</h2></div>
            <div className="panel__b kv">
              <div className="k">Account email</div><div className="v">{c.email ? <><span>{c.email}</span><CopyButton value={c.email} /></> : <span className="muted">Not saved</span>}</div>
              <div className="k">Account password</div><div className="v">{c.password === null ? <span className="lock">Only admins and account managers can see passwords</span> : <Secret value={c.password} />}</div>
              <div className="k">Store link</div><div className="v">{c.link ? <><a href={c.link} target="_blank" rel="noopener noreferrer" style={{ color: "var(--blue)", fontWeight: 600 }}>{c.link.replace(/^https?:\/\//, "")}</a><CopyButton value={c.link} /></> : <span className="muted">Not saved</span>}</div>
              <div className="k">Account registered</div><div className="v"><span className="num">{fmtDate(c.reg_date)}</span></div>
              <div className="k">Account active</div><div className="v">{c.active_date ? <span className="num">{fmtDate(c.active_date)}</span> : <span className="chip chip--warn">Not active yet</span>}</div>
            </div>
          </section>
          <section className="panel">
            <div className="panel__h"><h2>VPS</h2></div>
            <div className="panel__b stack">
              <div className="tiles">
                <div className="tile"><small>Server</small><b>{c.vps_name || "—"}</b></div>
                <div className="tile"><small>IP address</small><b className="num" style={{ fontSize: 14.5 }}>{c.vps_ip || "—"}</b></div>
                <div className="tile"><small>Location</small><b>{c.vps_location || "—"}</b></div>
                <div className="tile"><small>Login user</small><b>{c.vps_login === null ? <span className="lock">Admins only</span> : c.vps_login || "—"}</b></div>
              </div>
              <div className="tiles">
                <div className="tile"><small>Days since registration</small><b className="num">{c.reg_date ? daysBetween(c.reg_date, today) : "—"}</b></div>
                <div className="tile"><small>Days live</small><b className="num">{c.active_date ? daysBetween(c.active_date, today) : "—"}</b></div>
              </div>
            </div>
          </section>
        </div>

        <section className="panel">
          <div className="panel__h"><h2>Budget</h2><span className="muted small">Company expense is the total of every fulfilled order saved so far</span></div>
          <div className="panel__b">
            <div className="tiles">
              <div className="tile"><small>Client budget</small><b className="num">{money(c.client_budget_cents)}</b></div>
              <div className="tile"><small>Company allocated budget</small><b className="num">{money(c.company_budget_cents)}</b></div>
              <div className="tile"><small>Company expense</small><b className="num">{money(all.expense_cents)}</b></div>
              <div className={`tile ${left < 0 ? "tile--bad" : "tile--good"}`}><small>Company budget left</small><b className="num">{money(left)}</b></div>
            </div>
            {c.company_budget_cents > 0 && <>
              <div className="bar" role="img" aria-label={`${Math.round(used)}% of the company budget used`}><i style={{ width: `${Math.min(100, used)}%`, background: `var(--${used > 100 ? "bad" : used > 85 ? "warn" : "blue"})` }} /></div>
              <div className="meta">{Math.round(used)}% of the company allocated budget used</div>
            </>}
          </div>
        </section>

        <section className="panel">
          <div className="panel__h"><h2>Etsy orders</h2><span className="muted small">{allOrders.length} order{allOrders.length === 1 ? "" : "s"} · product cost {money(allOrders.reduce((a, o) => a + o.expense_cents, 0))}</span>{allOrders.length > 0 && <Link className="btn btn--sm" href={`/c/${c.id}/orders${undated.length ? "#undated" : ""}`}>Edit orders</Link>}</div>
          {allOrders.length ? (
            <div className="tbl tbl--flat">
              <table>
                <thead><tr><th>Etsy order #</th><th className="r">Product cost (what we paid)</th><th>Date</th><th>Remarks</th></tr></thead>
                <tbody>
                  {allOrders.map((o) => <tr key={o.id}><td className="num">{o.order_no}</td><td className="r num">{money(o.expense_cents)}</td><td>{o.date ? fmtDate(o.date) : <span className="chip chip--warn">No date</span>}</td><td className="muted small">{o.remark || "—"}</td></tr>)}
                </tbody>
                <tfoot><tr><td><b>Total</b></td><td className="r num"><b>{money(allOrders.reduce((a, o) => a + o.expense_cents, 0))}</b></td><td colSpan={2} /></tr></tfoot>
              </table>
            </div>
          ) : <div className="panel__b muted small">No orders saved yet.</div>}
        </section>

        <section className="panel">
          <div className="panel__h"><h2>Work in {monthName(month)}</h2>{undated.length > 0 && <Link href={`/c/${c.id}/orders#undated`} className="chip chip--warn">{undated.length} order{undated.length === 1 ? "" : "s"} without a date ({money(undated.reduce((a, o) => a + o.expense_cents, 0))})</Link>}<span className="muted small">Open a row to see its calendar</span></div>
          <div>
            {row("listings", n(f.listings, "Listings added"))}
            {row("orders", <>{n(f.received, "Received")}{n(f.fulfilled, "Fulfilled", "var(--good)")}{n(f.remaining, "Remaining", f.remaining ? "var(--warn)" : undefined)}{n(money(f.expense_cents), "Company expense")}{n(money(f.profit_cents), "Profit", f.profit_cents < 0 ? "var(--bad)" : "var(--good)")}</>)}
            {row("replies", n(f.replies, "Buyers replied"))}
            {row("refunds", <>{n(f.refunds, "Refunds")}{n(money(f.refund_cents), "Refunded value")}{n(f.open_refunds, "Still open", f.open_refunds ? "var(--bad)" : undefined)}</>)}
          </div>
        </section>

        <Remarks clientId={c.id} rows={notes} meId={user.id} moderator={can.moderate(user)} today={today} />
      </div>
    </>
  );
}
