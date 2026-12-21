import type { Metadata } from "next";
import Link from "next/link";
import { requireCan } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/perm";
import { fmtStamp } from "@/lib/format";
import { Crumbs } from "@/components/ui";

export const metadata: Metadata = { title: "Activity" };
const PAGE = 100;

export default async function ActivityPage({ searchParams }: PageProps<"/activity">) {
  await requireCan(can.viewActivity);
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const rows = await db.all<{ id: number; at: string; action: string; target: string; detail: string; name: string | null }>(`SELECT a.id, a.at, a.action, a.target, a.detail, u.name FROM audit a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT ? OFFSET ?`, [PAGE + 1, (page - 1) * PAGE]);
  const more = rows.length > PAGE;
  return (
    <>
      <Crumbs items={[{ href: "/", label: "Dashboard" }, { label: "Activity" }]} />
      <div className="head"><div><span className="eyebrow">Sign-ins, access changes, clients, deletions and downloads</span><h1>Activity</h1></div></div>
      <div className="tbl">
        <table>
          <thead><tr><th>When</th><th>Who</th><th>What</th><th>About</th><th>Detail</th></tr></thead>
          <tbody>
            {rows.slice(0, PAGE).map((r) => (
              <tr key={r.id}>
                <td className="small" style={{ whiteSpace: "nowrap" }}>{fmtStamp(r.at)}</td>
                <td>{r.name || <span className="muted">Unknown</span>}</td>
                <td><b style={{ fontWeight: 600, color: r.action.includes("failed") || r.action.includes("deleted") ? "var(--bad)" : undefined }}>{r.action}</b></td>
                <td>{r.target}</td>
                <td className="muted small">{r.detail}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="empty">Nothing yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
        {page > 1 && <Link className="btn" href={`?page=${page - 1}`}>Newer</Link>}
        {more && <Link className="btn" href={`?page=${page + 1}`}>Older</Link>}
      </div>
    </>
  );
}
