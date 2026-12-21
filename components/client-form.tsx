"use client";

import { submitWith } from "@/components/submit";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BRANDS, CLIENT_STATUS, PLATFORMS, ROLE_LABEL, type Role } from "@/lib/config";
import { centsToInput, todayStr } from "@/lib/format";
import { deleteClient, saveClient } from "@/app/actions/work";
import type { ClientFull } from "@/lib/data";
import { Overlay, CloseX } from "./overlay";
import { useToast } from "./toast";

type U = { id: number; name: string; role: Role };

export function ClientFormButton({ brand, platform, users, client, label, primary }: { brand: string; platform: string; users: U[]; client?: ClientFull; label: string; primary?: boolean }) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  const c = client;
  const close = () => { setOpen(false); setErr(""); };
  const submit = (fd: FormData) => start(async () => {
    const r = await saveClient(fd);
    if (!r.ok) return setErr(r.error);
    close();
    toast(c ? "Client updated" : "Client added");
    if (!c && r.id) router.push(`/c/${r.id}`); else router.refresh();
  });
  return (
    <>
      <button type="button" className={`btn ${primary ? "btn--pri" : ""}`} onClick={() => setOpen(true)}>{label}</button>
      {open && (
        <Overlay label={c ? "Edit client" : "Add client"} onClose={close}>
          <form onSubmit={submitWith(submit)} style={{ display: "contents" }}>
            <input type="hidden" name="id" value={c?.id ?? ""} />
            <div className="drawer__h"><div><span className="eyebrow">{c ? "Edit client" : "New client"}</span><h2>{c ? c.name : "Add client"}</h2></div><CloseX onClick={close} /></div>
            <div className="drawer__b">
              {err && <div className="err" role="alert">{err}</div>}
              <div className="fr">
                <div className="f"><label htmlFor="cf-brand">Brand</label><select id="cf-brand" name="brand" defaultValue={c?.brand ?? brand}>{BRANDS.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
                <div className="f"><label htmlFor="cf-platform">Platform</label><select id="cf-platform" name="platform" defaultValue={c?.platform ?? platform}>{PLATFORMS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
              </div>
              <div className="fr">
                <div className="f"><label htmlFor="cf-name">Client name</label><input id="cf-name" name="name" required maxLength={80} defaultValue={c?.name} autoFocus /></div>
                <div className="f"><label htmlFor="cf-store">Store name</label><input id="cf-store" name="store" required maxLength={80} defaultValue={c?.store} /></div>
              </div>
              <div className="fr">
                <div className="f"><label htmlFor="cf-email">Account email</label><input id="cf-email" name="email" type="email" maxLength={120} defaultValue={c?.email} autoComplete="off" /></div>
                <div className="f"><label htmlFor="cf-pass">Account password</label><input id="cf-pass" name="password" maxLength={200} defaultValue={c?.password ?? ""} autoComplete="off" /><small>Stored encrypted.</small></div>
              </div>
              <div className="f"><label htmlFor="cf-link">Store link</label><input id="cf-link" name="link" type="url" placeholder="https://" maxLength={300} defaultValue={c?.link} /></div>
              <div className="fr">
                <div className="f"><label htmlFor="cf-cb">Client budget ($)</label><input id="cf-cb" name="client_budget" inputMode="decimal" placeholder="0.00" defaultValue={centsToInput(c?.client_budget_cents)} /></div>
                <div className="f"><label htmlFor="cf-kb">Company allocated budget ($)</label><input id="cf-kb" name="company_budget" inputMode="decimal" placeholder="0.00" defaultValue={centsToInput(c?.company_budget_cents)} /></div>
              </div>
              <div className="fr">
                <div className="f"><label htmlFor="cf-vn">VPS name</label><input id="cf-vn" name="vps_name" placeholder="VPS-01" maxLength={60} defaultValue={c?.vps_name} /></div>
                <div className="f"><label htmlFor="cf-vi">VPS IP address</label><input id="cf-vi" name="vps_ip" maxLength={60} defaultValue={c?.vps_ip} /></div>
              </div>
              <div className="fr">
                <div className="f"><label htmlFor="cf-vl">VPS location</label><input id="cf-vl" name="vps_location" maxLength={80} defaultValue={c?.vps_location} /></div>
                <div className="f"><label htmlFor="cf-vu">VPS login user</label><input id="cf-vu" name="vps_login" maxLength={120} defaultValue={c?.vps_login ?? ""} autoComplete="off" /></div>
              </div>
              <div className="fr">
                <div className="f"><label htmlFor="cf-reg">Account registration date</label><input id="cf-reg" name="reg_date" type="date" defaultValue={c?.reg_date ?? todayStr()} /></div>
                <div className="f"><label htmlFor="cf-act">Account active date</label><input id="cf-act" name="active_date" type="date" defaultValue={c?.active_date ?? ""} /></div>
              </div>
              <div className="fr">
                <div className="f"><label htmlFor="cf-status">Status</label><select id="cf-status" name="status" defaultValue={c?.status ?? "pending"}>{Object.entries(CLIENT_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                <div className="f"><label htmlFor="cf-mgr">Handled by</label><select id="cf-mgr" name="manager_id" defaultValue={c?.manager_id ?? ""}><option value="">Nobody yet</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name} ({ROLE_LABEL[u.role]})</option>)}</select></div>
              </div>
            </div>
            <div className="drawer__f"><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn btn--pri" disabled={pending}>{pending ? "Saving…" : c ? "Save changes" : "Add client"}</button></div>
          </form>
        </Overlay>
      )}
    </>
  );
}

export function DeleteClientButton({ id, store, back }: { id: number; store: string; back: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  const close = () => { setOpen(false); setTyped(""); setErr(""); };
  return (
    <>
      <button type="button" className="btn btn--danger" onClick={() => setOpen(true)}>Delete client</button>
      {open && (
        <Overlay kind="modal" label="Delete client" onClose={close}>
          <div className="modal__h"><div><span className="eyebrow">Cannot be undone</span><h2>Delete {store}?</h2></div><CloseX onClick={close} /></div>
          <div className="modal__b">
            <p>This deletes the client and every listing, order, reply, refund and remark saved for it.</p>
            {err && <div className="err" role="alert">{err}</div>}
            <div className="f"><label htmlFor="del-typed">Type <b>{store}</b> to confirm</label><input id="del-typed" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus autoComplete="off" /></div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button type="button" className="btn" onClick={close}>Cancel</button>
              <button type="button" className="btn btn--danger-solid" disabled={pending || typed.trim().toLowerCase() !== store.toLowerCase()} onClick={() => start(async () => {
                const r = await deleteClient(id, typed);
                if (!r.ok) return setErr(r.error);
                toast("Client deleted");
                router.push(back);
              })}>{pending ? "Deleting…" : "Delete client"}</button>
            </div>
          </div>
        </Overlay>
      )}
    </>
  );
}
