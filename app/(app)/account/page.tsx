import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLE_LABEL } from "@/lib/config";
import { fmtStamp } from "@/lib/format";
import { Crumbs } from "@/components/ui";
import { PasswordForm, SignOutOthers } from "./forms";

export const metadata: Metadata = { title: "My account" };

const WHAT: Record<string, string> = {
  developer: "Full control of everything, including appointing the owner.",
  owner: "Invite people, change roles, turn accounts off, transfer ownership, plus everything an Admin can do.",
  admin: "Add, edit and delete clients, see client passwords, plus all daily work.",
  manager: "Add clients and edit their details (platform, store, account login, VPS), see client passwords, plus all daily work. Deleting clients stays with Admins.",
  team: "Fill in listings, orders, buyer replies, refunds and remarks. Client passwords stay hidden.",
};

export default async function AccountPage() {
  const me = await requireUser();
  const sessions = await db.all<{ id: string; created_at: string; last_seen_at: string; ip: string; user_agent: string }>("SELECT id, created_at, last_seen_at, ip, user_agent FROM sessions WHERE user_id = ? ORDER BY last_seen_at DESC", [me.id]);
  return (
    <>
      <Crumbs items={[{ href: "/", label: "Dashboard" }, { label: "My account" }]} />
      <div className="head"><div><span className="eyebrow">{me.email}</span><h1>{me.name}</h1></div></div>
      <div className="grid2">
        <div className="stack">
          <section className="panel">
            <div className="panel__h"><h2>Your role</h2><span className={`role role--${me.role}`}>{ROLE_LABEL[me.role]}</span></div>
            <div className="panel__b"><p>{WHAT[me.role]}</p></div>
          </section>
          <PasswordForm />
        </div>
        <section className="panel">
          <div className="panel__h"><h2>Signed-in devices</h2><SignOutOthers disabled={sessions.length < 2} /></div>
          <div className="panel__b" style={{ display: "grid", gap: 10 }}>
            {sessions.map((s) => (
              <div key={s.id} className="tile">
                <small>{s.id === me.sessionId ? "This device" : `IP ${s.ip}`}</small>
                <b style={{ fontWeight: 500, fontSize: 13 }}>{s.user_agent.slice(0, 90) || "Unknown browser"}</b>
                <span className="muted small">Signed in {fmtStamp(s.created_at)} · last active {fmtStamp(s.last_seen_at)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
