"use client";

import { submitWith } from "@/components/submit";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createInvite, createResetLink, revokeInvite, setActive, setRole, transferOwnership } from "@/app/actions/team";
import { ROLE_LABEL, type Role } from "@/lib/config";
import type { GivenRole } from "@/lib/perm";
import { CopyButton } from "@/components/copy";
import { Overlay, CloseX } from "@/components/overlay";
import { useToast } from "@/components/toast";

function LinkResult({ link, text }: { link: string; text: string }) {
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div className="okmsg">{text}</div>
      <div className="linkbox"><code title={link}>{link}</code><CopyButton value={link} label="Copy link" /></div>
      <span className="muted small">Copy it now. For safety it is not shown again. Send it only to that person.</span>
    </div>
  );
}

export function InviteBox({ roles }: { roles: GivenRole[] }) {
  const [link, setLink] = useState(""), [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <section className="panel">
      <div className="panel__h"><h2>Invite someone</h2></div>
      <form className="panel__b" style={{ display: "grid", gap: 12 }} onSubmit={submitWith((fd) => start(async () => {
        const r = await createInvite(fd);
        if (!r.ok) { setErr(r.error); setLink(""); return; }
        setErr(""); setLink(r.link!); router.refresh();
      }))}>
        <p className="muted small">Nobody can sign up on their own. Make a link, send it to the person, and they set their own email and password. The link expires the moment it is opened, so it works only once; after that they sign in normally from any device.</p>
        {err && <div className="err" role="alert">{err}</div>}
        <div className="fr">
          <div className="f"><label htmlFor="iv-role">Role</label><select id="iv-role" name="role" defaultValue="team"><option value="team">Team: daily work, passwords hidden</option><option value="manager">Account Manager: also adds and edits clients</option>{roles.includes("admin") && <option value="admin">Admin: also deletes clients and invites people</option>}</select></div>
          <div className="f"><label htmlFor="iv-days">Link expires in</label><select id="iv-days" name="days" defaultValue="7"><option value="1">1 day</option><option value="3">3 days</option><option value="7">7 days</option><option value="14">14 days</option></select></div>
        </div>
        <div className="fr">
          <div className="f"><label htmlFor="iv-email">Their email (optional)</label><input id="iv-email" name="email" type="email" placeholder="Locks the link to this email" /></div>
          <div className="f"><label htmlFor="iv-note">Note (optional)</label><input id="iv-note" name="note" maxLength={80} placeholder="e.g. New listing staff" /></div>
        </div>
        <div><button className="btn btn--pri" disabled={pending}>{pending ? "Making link…" : "Make invite link"}</button></div>
        {link && <LinkResult link={link} text="Invite link ready." />}
      </form>
    </section>
  );
}

export function OwnershipBox({ ownerName, me, candidates }: { ownerName: string | null; me: { role: Role }; candidates: { id: number; name: string; role: Role }[] }) {
  const [open, setOpen] = useState(false), [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter(), toast = useToast();
  const close = () => { setOpen(false); setErr(""); };
  const dev = me.role === "developer";
  return (
    <section className="panel">
      <div className="panel__h"><h2>Ownership</h2></div>
      <div className="panel__b" style={{ display: "grid", gap: 12 }}>
        <div className="tile"><small>Current owner</small><b>{ownerName ?? "No owner yet"}</b></div>
        <p className="muted small">There is always at most one owner. Nobody can make themselves the owner. {dev ? "As the developer you can appoint the owner." : "Only you can hand ownership to someone else; you then become an Admin."}</p>
        <div><button type="button" className="btn" disabled={!candidates.length} onClick={() => setOpen(true)}>{dev && !ownerName ? "Appoint owner" : dev ? "Change owner" : "Transfer ownership"}</button></div>
        {!candidates.length && <span className="muted small">Invite someone first. Ownership can go to an active Admin or Team member.</span>}
      </div>
      {open && (
        <Overlay kind="modal" label="Transfer ownership" onClose={close}>
          <form onSubmit={submitWith((fd) => start(async () => {
            const r = await transferOwnership(fd);
            if (!r.ok) return setErr(r.error);
            toast(r.message || "Ownership changed"); close(); router.refresh();
          }))}>
            <div className="modal__h"><div><span className="eyebrow">Important</span><h2>{dev ? "Appoint the owner" : "Transfer ownership"}</h2></div><CloseX onClick={close} /></div>
            <div className="modal__b">
              <p>{dev ? "The person you choose becomes the owner. The current owner, if any, becomes an Admin." : "The person you choose becomes the owner and gets full control of the team. You become an Admin and cannot undo this yourself."}</p>
              {err && <div className="err" role="alert">{err}</div>}
              <div className="f"><label htmlFor="ow-user">New owner</label><select id="ow-user" name="userId" required defaultValue="">{<option value="" disabled>Choose a person</option>}{candidates.map((c) => <option key={c.id} value={c.id}>{c.name} ({ROLE_LABEL[c.role]})</option>)}</select></div>
              <div className="f"><label htmlFor="ow-pw">Your password</label><input id="ow-pw" name="password" type="password" required autoComplete="current-password" /></div>
              <div className="f"><label htmlFor="ow-confirm">Type TRANSFER to confirm</label><input id="ow-confirm" name="confirm" required autoComplete="off" /></div>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn btn--danger-solid" disabled={pending}>{pending ? "Working…" : dev ? "Appoint owner" : "Transfer ownership"}</button></div>
            </div>
          </form>
        </Overlay>
      )}
    </section>
  );
}

export function UserRowActions({ user }: { user: { id: number; name: string; role: Role; active: boolean } }) {
  const [pending, start] = useTransition();
  const [link, setLink] = useState("");
  const router = useRouter(), toast = useToast();
  const run = (fn: () => Promise<{ ok: boolean; error?: string; link?: string }>, done: string) => start(async () => {
    const r = await fn();
    if (!r.ok) return toast(r.error || "That did not work.", true);
    if (r.link) setLink(r.link); else toast(done);
    router.refresh();
  });
  return (
    <div style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
      {user.role !== "owner" && (
        <select aria-label={`Role for ${user.name}`} className="btn btn--sm" value={user.role} disabled={pending} onChange={(e) => run(() => setRole(user.id, e.target.value), "Role changed")}>
          <option value="admin">Admin</option><option value="manager">Account Manager</option><option value="team">Team</option>
        </select>
      )}
      {user.active && <button type="button" className="btn btn--sm" disabled={pending} onClick={() => run(() => createResetLink(user.id), "")}>Reset link</button>}
      <button type="button" className={`btn btn--sm ${user.active ? "btn--danger" : ""}`} disabled={pending} onClick={() => run(() => setActive(user.id, !user.active), user.active ? "Account turned off" : "Account turned on")}>{user.active ? "Turn off" : "Turn on"}</button>
      {link && (
        <Overlay kind="modal" label="Password reset link" onClose={() => setLink("")}>
          <div className="modal__h"><div><span className="eyebrow">{user.name}</span><h2>Password reset link</h2></div><CloseX onClick={() => setLink("")} /></div>
          <div className="modal__b" style={{ textAlign: "left" }}><LinkResult link={link} text="Reset link ready. It works once and expires in 24 hours." /></div>
        </Overlay>
      )}
    </div>
  );
}

export function InviteRowActions({ id }: { id: number }) {
  const [pending, start] = useTransition();
  const router = useRouter(), toast = useToast();
  return <button type="button" className="btn btn--sm btn--danger" disabled={pending} onClick={() => start(async () => { const r = await revokeInvite(id); if (!r.ok) return toast(r.error, true); toast("Link cancelled"); router.refresh(); })}>Cancel link</button>;
}
