// Small presentational pieces shared by server and client components.
import Link from "next/link";
import { BRANDS, CLIENT_STATUS, PLATFORMS, ROLE_LABEL, type ModuleId, type Role } from "@/lib/config";

export function BrandLogo({ id, size = "lg" }: { id: string; size?: "lg" | "sm" }) {
  const b = BRANDS.find((x) => x.id === id);
  if (!b) return null;
  // eslint-disable-next-line @next/next/no-img-element
  if (b.logo) return <img src={b.logo} alt={b.name} style={size === "sm" ? { height: 26, width: "auto" } : undefined} />;
  return <span className="wordmark" style={size === "sm" ? { fontSize: 18 } : undefined}>Ecom<span>Digitz</span></span>;
}

export function PlatformLogo({ id }: { id: string }) {
  const p = PLATFORMS.find((x) => x.id === id);
  if (!p) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return p.img ? <img src={p.img} alt={p.name} /> : <span className="etsy">Etsy</span>;
}

export function StatusChip({ s }: { s: keyof typeof CLIENT_STATUS }) {
  const cls = s === "active" ? "good" : s === "paused" ? "mute" : "warn";
  return <span className={`chip chip--${cls}`}>{CLIENT_STATUS[s]}</span>;
}
export const RoleChip = ({ r }: { r: Role }) => <span className={`role role--${r}`}>{ROLE_LABEL[r]}</span>;

export function DeliveryChip({ s }: { s: string }) {
  if (!s) return null;
  const cls = s === "Delivered" ? "good" : s === "Returned" ? "bad" : s === "Processing" ? "mute" : "info";
  return <span className={`chip chip--${cls}`}>{s}</span>;
}
export function RefundChip({ s }: { s: string }) {
  const cls = s === "Refunded" ? "good" : s === "Rejected" ? "mute" : s === "Approved" ? "info" : "warn";
  return <span className={`chip chip--${cls}`}>{s}</span>;
}

export function Crumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      {items.map((it, i) => (
        <span key={i} style={{ display: "contents" }}>
          {i > 0 && <span aria-hidden="true">/</span>}
          {it.href ? <Link href={it.href}>{it.label}</Link> : <b>{it.label}</b>}
        </span>
      ))}
    </nav>
  );
}

const ICONS: Record<ModuleId | "download", string> = {
  listings: "M4 6h10M4 12h10M4 18h7M17 15v6M14 18h6",
  orders: "M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10",
  replies: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12zM8.5 11h7M8.5 14h4",
  refunds: "M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7.5v9M14.5 9.5c-.4-.9-1.4-1.5-2.5-1.5-1.4 0-2.5.8-2.5 2s1.1 1.6 2.5 1.9 2.5.8 2.5 2-1.1 2-2.5 2c-1.2 0-2.2-.6-2.6-1.6",
  download: "M12 4v11M7 10l5 5 5-5M5 20h14",
};
export function Icon({ name, size = 22 }: { name: keyof typeof ICONS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

/** A small area chart of one value per day. */
export function Spark({ values, days }: { values: number[]; days: number }) {
  if (!values.length) return <svg className="spark" aria-hidden="true" />;
  const W = 150, H = 30, max = Math.max(1, ...values);
  const x = (i: number) => (i / Math.max(1, days - 1)) * (W - 4) + 2, y = (v: number) => H - 3 - (v / max) * (H - 8);
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const lx = x(values.length - 1), ly = y(values[values.length - 1]);
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <line x1="2" x2={W - 2} y1={H - 3} y2={H - 3} stroke="var(--line)" strokeWidth="1" />
      <polygon points={`2,${H - 3} ${pts} ${lx.toFixed(1)},${H - 3}`} fill="var(--blue-soft)" />
      <polyline points={pts} fill="none" stroke="var(--blue)" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r="2.6" fill="var(--blue)" />
    </svg>
  );
}

export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
