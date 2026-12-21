import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { clientStats } from "@/lib/data";
import { PLATFORMS, brandOf } from "@/lib/config";
import { BrandLogo, Crumbs, PlatformLogo } from "@/components/ui";

export async function generateMetadata({ params }: PageProps<"/b/[brand]">): Promise<Metadata> {
  return { title: brandOf((await params).brand)?.name ?? "Brand" };
}

export default async function BrandPage({ params }: PageProps<"/b/[brand]">) {
  const b = brandOf((await params).brand);
  if (!b) notFound();
  const all = await clientStats({ brand: b.id });
  return (
    <>
      <Crumbs items={[{ href: "/", label: "Dashboard" }, { label: b.name }]} />
      <div className="head"><div><span className="eyebrow">Choose a platform</span><div className="brand__logo"><BrandLogo id={b.id} /></div></div></div>
      <div className="plats">
        {PLATFORMS.map((p) => {
          const list = all.filter((c) => c.platform === p.id);
          const pend = list.reduce((a, c) => a + c.pending, 0);
          return (
            <Link key={p.id} href={`/b/${b.id}/${p.id}`} className="plat">
              <div className="plat__logo"><PlatformLogo id={p.id} /></div>
              <div className="plat__row">
                <span><b>{list.length}</b> clients</span>
                <span><b>{list.filter((c) => c.status === "active").length}</b> active</span>
                <span style={pend ? { color: "var(--warn)" } : undefined}><b style={pend ? { color: "var(--warn)" } : undefined}>{pend}</b> pending</span>
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
