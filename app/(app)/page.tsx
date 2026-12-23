import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { attention, clientStats } from "@/lib/data";
import { BRANDS, brandOf, clientLabel, platformOf } from "@/lib/config";
import { fmtDate, fmtDay, todayStr } from "@/lib/format";
import { BrandLogo } from "@/components/ui";

export default async function Home() {
  const user = await requireUser();
  const all = await clientStats();
  const att = attention(all, 10);
  const today = todayStr();
  const sum = (list: typeof all, k: "pending" | "open_refunds" | "month_orders") => list.reduce((a, c) => a + c[k], 0);
  const updatedToday = all.filter((c) => c.last_update === today).length;
  const active = all.filter((c) => c.status === "active").length;
  return (
    <>
      <div className="head">
        <div><span className="eyebrow">{fmtDay(today)}</span><h1>Good to see you, {user.name.split(" ")[0]}</h1></div>
      </div>
      <div className="kpis">
        <div className="kpi"><small>Active clients</small><b>{active}</b></div>
        <div className="kpi kpi--good"><small>Updated today</small><b>{updatedToday}<span className="muted small"> / {active}</span></b></div>
        <div className="kpi"><small>Orders this month</small><b>{sum(all, "month_orders")}</b></div>
        <div className={`kpi ${sum(all, "pending") ? "kpi--warn" : ""}`}><small>Orders pending</small><b>{sum(all, "pending")}</b></div>
        <div className={`kpi ${sum(all, "open_refunds") ? "kpi--bad" : ""}`}><small>Open refunds</small><b>{sum(all, "open_refunds")}</b></div>
      </div>
      <div className="brands">
        {BRANDS.map((b) => {
          const list = all.filter((c) => c.brand === b.id);
          const p = sum(list, "pending"), r = sum(list, "open_refunds");
          return (
            <Link key={b.id} href={`/b/${b.id}`} className="brand">
              <div className="brand__logo"><BrandLogo id={b.id} /></div>
              <div className="stats">
                <div className="stat"><b>{list.length}</b><small>Clients</small></div>
                <div className="stat"><b>{sum(list, "month_orders")}</b><small>Orders this month</small></div>
                <div className={`stat ${p ? "stat--warn" : ""}`}><b>{p}</b><small>Orders pending</small></div>
                <div className={`stat ${r ? "stat--bad" : ""}`}><b>{r}</b><small>Open refunds</small></div>
              </div>
              <span className="go">Open {b.name} →</span>
            </Link>
          );
        })}
      </div>
      <section className="panel">
        <div className="panel__h"><h2>Needs attention</h2><span className="muted small">Open refunds, pending orders and active stores with no update since yesterday</span></div>
        <div className="att">
          {att.length ? att.map((a, i) => (
            <Link key={i} href={`/c/${a.client.id}`}>
              <i className={`sev sev--${a.level}`} />
              <div><strong>{clientLabel(a.client)}</strong><span>{brandOf(a.client.brand)?.name} · {platformOf(a.client.platform)?.name} · {a.text.replace(/\d{4}-\d{2}-\d{2}/, (d) => fmtDate(d))}</span></div>
              <span className="go">Open</span>
            </Link>
          )) : <div className="empty">{all.length ? "Everything is up to date." : "No clients yet. Open a brand and a platform to add the first client."}</div>}
        </div>
      </section>
    </>
  );
}
