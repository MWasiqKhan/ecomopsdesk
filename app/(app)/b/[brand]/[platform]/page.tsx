import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { activeUsers, clientStats } from "@/lib/data";
import { can } from "@/lib/perm";
import { brandOf, platformOf } from "@/lib/config";
import { Crumbs, PlatformLogo } from "@/components/ui";
import { ClientTable } from "./table";
import { ClientFormButton } from "@/components/client-form";

export async function generateMetadata({ params }: PageProps<"/b/[brand]/[platform]">): Promise<Metadata> {
  const p = await params;
  return { title: `${brandOf(p.brand)?.name ?? ""} · ${platformOf(p.platform)?.name ?? ""}` };
}

export default async function PlatformPage({ params }: PageProps<"/b/[brand]/[platform]">) {
  const user = await requireUser();
  const p = await params;
  const b = brandOf(p.brand), pl = platformOf(p.platform);
  if (!b || !pl) notFound();
  const [rows, team] = await Promise.all([clientStats({ brand: b.id, platform: pl.id }), activeUsers()]);
  return (
    <>
      <Crumbs items={[{ href: "/", label: "Dashboard" }, { href: `/b/${b.id}`, label: b.name }, { label: pl.name }]} />
      <div className="head">
        <div><span className="eyebrow">{b.name}</span><div className="plat__logo"><PlatformLogo id={pl.id} /></div></div>
        {can.manageClients(user) && <ClientFormButton brand={b.id} platform={pl.id} users={team} label="+ Add client" primary />}
      </div>
      <ClientTable rows={rows} brand={b.name} platform={pl.name} />
    </>
  );
}
