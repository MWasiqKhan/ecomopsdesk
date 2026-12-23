import type { Metadata } from "next";
import { requireCan } from "@/lib/auth";
import { db } from "@/lib/db";
import { users } from "@/lib/data";
import { can, canManageUser, inviteRoles, isGivenRole } from "@/lib/perm";
import { ROLE_LABEL, type Role } from "@/lib/config";
import { fmtStamp } from "@/lib/format";
import { Crumbs } from "@/components/ui";
import { InviteBox, InviteRowActions, OwnershipBox, UserRowActions } from "./controls";

export const metadata: Metadata = { title: "Team & access" };

type InviteRow = { id: number; kind: "invite" | "reset"; role: Role | null; email: string | null; note: string; created_at: string; expires_at: string; used_at: string | null; revoked_at: string | null; opened_at: string | null; by_name: string | null; for_name: string | null; used_name: string | null };

export default async function TeamPage() {
  const me = await requireCan(can.invite);
  const full = can.manageTeam(me); // owner and developer; an admin only makes and sees their own invites
  const list = full ? await users() : [];
  const invites = await db.all<InviteRow>(`SELECT i.id, i.kind, i.role, i.email, i.note, i.created_at, i.expires_at, i.used_at, i.revoked_at, i.opened_at, c.name AS by_name, t.name AS for_name, u.name AS used_name
    FROM invites i LEFT JOIN users c ON c.id = i.created_by LEFT JOIN users t ON t.id = i.user_id LEFT JOIN users u ON u.id = i.used_by
    ${full ? "" : "WHERE i.created_by = ? AND i.kind = 'invite'"} ORDER BY i.id DESC LIMIT 40`, full ? [] : [me.id]);
  const now = new Date().toISOString();
  const formOpen = (i: InviteRow) => !!i.opened_at && Date.parse(i.opened_at) + 30 * 6e4 > Date.now();
  const state = (i: InviteRow) => i.used_at ? <span className="chip chip--good">Used by {i.used_name}</span> : i.revoked_at ? <span className="chip chip--mute">Cancelled</span> : i.opened_at ? (formOpen(i) ? <span className="chip chip--info">Opened, filling in the form</span> : <span className="chip chip--mute">Opened, no account made</span>) : i.expires_at < now ? <span className="chip chip--mute">Expired</span> : <span className="chip chip--info">Waiting</span>;
  const owner = list.find((u) => u.role === "owner");
  const candidates = list.filter((u) => u.active && isGivenRole(u.role)).map((u) => ({ id: u.id, name: u.name, role: u.role }));
  return (
    <>
      <Crumbs items={[{ href: "/", label: "Dashboard" }, { label: full ? "Team & access" : "Invite" }]} />
      <div className="head"><div><span className="eyebrow">{full ? `Only the owner${me.role === "developer" ? " and the developer" : ""} can see this page` : "Admins can invite Account Managers and Team members"}</span><h1>{full ? <>Team &amp; access</> : "Invite people"}</h1></div></div>
      <div className="stack">
        <div className="grid2">
          <InviteBox roles={inviteRoles(me)} />
          {full && <OwnershipBox ownerName={owner?.name ?? null} me={{ role: me.role }} candidates={candidates} />}
        </div>

        {full && (

        <section className="panel">
          <div className="panel__h"><h2>People</h2><span className="muted small">{list.filter((u) => u.active).length} active · {list.length} total</span></div>
          <div className="tbl" style={{ border: 0, boxShadow: "none", borderRadius: 0 }}>
            <table>
              <thead><tr><th>Name</th><th>Role</th><th>Status</th><th>Invited by</th><th>Last sign-in</th><th className="r">Actions</th></tr></thead>
              <tbody>
                {list.map((u) => (
                  <tr key={u.id}>
                    <td><div className="cname">{u.name}{u.id === me.id && <span className="muted small"> (you)</span>}</div><div className="cstore">{u.email}</div></td>
                    <td><span className={`role role--${u.role}`}>{ROLE_LABEL[u.role]}</span></td>
                    <td>{u.active ? <span className="chip chip--good">Active</span> : <span className="chip chip--mute">Turned off</span>}</td>
                    <td>{u.invited_by_name || "—"}</td>
                    <td className="small">{fmtStamp(u.last_login_at)}</td>
                    <td className="r">{canManageUser(me, u) ? <UserRowActions user={{ id: u.id, name: u.name, role: u.role, active: !!u.active }} /> : <span className="muted small">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        )}

        <section className="panel">
          <div className="panel__h"><h2>{full ? "Invite and reset links" : "Your invite links"}</h2><span className="muted small">Links are shown only once, when they are made. Here you can see and cancel them.</span></div>
          <div className="tbl" style={{ border: 0, boxShadow: "none", borderRadius: 0 }}>
            <table>
              <thead><tr><th>Link</th><th>For</th><th>Made by</th><th>Made</th><th>Expires</th><th>Status</th><th className="r"></th></tr></thead>
              <tbody>
                {invites.map((i) => (
                  <tr key={i.id}>
                    <td>{i.kind === "reset" ? "Password reset" : <>Invite as <b>{ROLE_LABEL[i.role!]}</b></>}</td>
                    <td>{i.kind === "reset" ? i.for_name : i.email || i.note || <span className="muted">Anyone with the link</span>}</td>
                    <td>{i.by_name}</td>
                    <td className="small">{fmtStamp(i.created_at)}</td>
                    <td className="small">{fmtStamp(i.expires_at)}</td>
                    <td>{state(i)}</td>
                    <td className="r">{!i.used_at && !i.revoked_at && !i.opened_at && i.expires_at > now && <InviteRowActions id={i.id} />}</td>
                  </tr>
                ))}
                {!invites.length && <tr><td colSpan={7} className="empty">No links made yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
