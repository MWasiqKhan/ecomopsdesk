"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ClientStat } from "@/lib/data";
import { addDays, fmtDate, money, monthName, todayStr } from "@/lib/format";
import { StatusChip } from "@/components/ui";

function Last({ d }: { d: string | null }) {
  if (!d) return <span className="muted">No updates yet</span>;
  const t = todayStr();
  if (d === t) return <>Today</>;
  if (d === addDays(t, -1)) return <>Yesterday</>;
  return <span style={{ color: "var(--bad)" }}>{fmtDate(d)}</span>;
}

export function ClientTable({ rows, brand, platform }: { rows: ClientStat[]; brand: string; platform: string }) {
  const [q, setQ] = useState("");
  const router = useRouter();
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter((c) => `${c.name} ${c.store} ${c.email}`.toLowerCase().includes(s)) : rows;
  }, [q, rows]);
  const month = monthName(todayStr().slice(0, 7)).split(" ")[0];
  return (
    <>
      <div className="tools">
        <label className="sr-only" htmlFor="q">Search clients</label>
        <input id="q" className="search" type="search" placeholder="Search name, store or email" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="muted">{list.length} client{list.length === 1 ? "" : "s"}</span>
      </div>
      <div className="tbl">
        <table>
          <thead><tr><th>Client</th><th>Status</th><th>VPS</th><th>Handled by</th><th>Last update</th><th className="r">Orders ({month})</th><th className="r">All orders</th><th className="r">Product cost</th><th className="r">Pending</th><th className="r">Open refunds</th></tr></thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id} className="rowlink" onClick={() => router.push(`/c/${c.id}`)}>
                <td><a href={`/c/${c.id}`} onClick={(e) => e.preventDefault()} className="cname">{c.name}</a><div className="cstore">{c.store}</div></td>
                <td><StatusChip s={c.status} /></td>
                <td>{c.vps_name || "—"}</td>
                <td>{c.manager_name || "—"}</td>
                <td><Last d={c.last_update} /></td>
                <td className="r num">{c.month_orders}</td>
                <td className="r num">{c.order_count}</td>
                <td className="r num">{money(c.cost_cents)}</td>
                <td className="r num" style={c.pending ? { color: "var(--warn)" } : undefined}>{c.pending}</td>
                <td className="r num" style={c.open_refunds ? { color: "var(--bad)" } : undefined}>{c.open_refunds}</td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={10} className="empty">{q ? "No client matches your search." : `No ${platform} clients for ${brand} yet.`}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
