"use client";

import { submitWith } from "@/components/submit";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addRemark, deleteRemark } from "@/app/actions/work";
import type { RemarkRow } from "@/lib/data";
import { fmtDate } from "@/lib/format";
import { useToast } from "@/components/toast";

export function Remarks({ clientId, rows, meId, moderator, today }: { clientId: number; rows: RemarkRow[]; meId: number; moderator: boolean; today: string }) {
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const toast = useToast();
  return (
    <section className="panel">
      <div className="panel__h"><h2>Remarks</h2><span className="muted small">{rows.length} note{rows.length === 1 ? "" : "s"}</span></div>
      <div className="panel__b">
        <div className="notes">
          {rows.map((r) => (
            <div className="note" key={r.id}>
              <span className="note__d">{fmtDate(r.date)}</span>
              <div><p>{r.text}</p><small>Added by {r.created_by_name || "a removed account"}</small></div>
              {(moderator || r.created_by === meId) ? (
                <button type="button" className="btn btn--sm btn--ghost btn--danger" disabled={pending} onClick={() => start(async () => {
                  const res = await deleteRemark(r.id);
                  if (!res.ok) return toast(res.error, true);
                  toast("Remark deleted"); router.refresh();
                })}>Delete</button>
              ) : <span />}
            </div>
          ))}
          {!rows.length && <div className="muted small">No remarks yet.</div>}
        </div>
        <form ref={form} className="note-add" onSubmit={submitWith((fd) => start(async () => {
          const res = await addRemark(fd);
          if (!res.ok) return setErr(res.error);
          setErr(""); form.current?.reset(); toast("Remark added"); router.refresh();
        }))}>
          <input type="hidden" name="client_id" value={clientId} />
          <div className="f"><label htmlFor="rm-date">Date</label><input id="rm-date" name="date" type="date" defaultValue={today} required /></div>
          <div className="f"><label htmlFor="rm-text">Remark</label><textarea id="rm-text" name="text" rows={2} maxLength={2000} placeholder="Write a note about this client" required /></div>
          <button className="btn btn--pri" disabled={pending}>Add remark</button>
        </form>
        {err && <div className="err" role="alert" style={{ marginTop: 10 }}>{err}</div>}
      </div>
    </section>
  );
}
