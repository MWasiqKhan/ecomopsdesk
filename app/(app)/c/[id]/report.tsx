"use client";

import { useEffect, useState, useTransition } from "react";
import { getReport } from "@/app/actions/report";
import type { Report, ReportKind } from "@/lib/report";
import { addMonths, monthName, todayStr } from "@/lib/format";
import { Overlay, CloseX } from "@/components/overlay";
import { BrandLogo, Icon } from "@/components/ui";
import { clientLabel } from "@/lib/config";

const periods = () => {
  const m = todayStr().slice(0, 7);
  return [0, -1, -2, -3, -4, -5].map((n) => { const v = addMonths(m, n); return { value: v, label: monthName(v) }; }).concat({ value: "all", label: "All time" });
};

function Preview({ r }: { r: Report }) {
  return (
    <article className="rep">
      <div className="rep__h">
        <div style={{ display: "grid", gap: 6 }}><BrandLogo id={r.brand} /><span className="muted small">{clientLabel({ name: r.client, store: r.store })} · {r.platform}</span></div>
        <div className="rep__t"><b>{r.title}</b><span>Period: {r.period}</span><span>Generated {r.made} by {r.by}</span></div>
      </div>
      {r.sections.map((s) => (
        <section key={s.title}>
          <h4>{s.title}</h4>
          {"kv" in s && <div className="kvg">{s.kv.map(([k, v, hi]) => <div key={k} className={hi ? "hi" : ""}><span>{k}</span><b>{v}</b></div>)}</div>}
          {"stats" in s && <div className="stg">{s.stats.map(([k, v]) => <div key={k}><small>{k}</small><b>{v}</b></div>)}</div>}
          {"table" in s && (s.table.rows.length ? (
            <div className="rtw"><table className="rt">
              <thead><tr>{s.table.head.map((h, i) => <th key={h} className={s.table.num?.includes(i) ? "n" : ""}>{h}</th>)}</tr></thead>
              <tbody>{s.table.rows.map((row, ri) => <tr key={ri}>{row.map((v, i) => <td key={i} className={s.table.num?.includes(i) ? "n" : ""}>{v}</td>)}</tr>)}</tbody>
              {s.table.foot && <tfoot><tr>{s.table.foot.map((v, i) => <td key={i} className={s.table.num?.includes(i) ? "n" : ""}>{v}</td>)}</tr></tfoot>}
            </table></div>
          ) : <div className="muted small">Nothing recorded in this period.</div>)}
        </section>
      ))}
      <div className="rep__f">{r.footer}</div>
    </article>
  );
}

export function ReportButton({ clientId, name, store }: { clientId: number; name: string; store: string }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ReportKind | null>(null);
  const [period, setPeriod] = useState(todayStr().slice(0, 7));
  const [report, setReport] = useState<Report | null>(null);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => {
    if (!open || !kind) return;
    start(async () => {
      const r = await getReport(clientId, kind, period);
      if (r.ok) { setReport(r.report); setErr(""); } else { setReport(null); setErr(r.error); }
    });
  }, [open, kind, period, clientId]);
  const close = () => { setOpen(false); setKind(null); setReport(null); setErr(""); };
  const select = (
    <>
      <label className="sr-only" htmlFor="rp-period">Report period</label>
      <select id="rp-period" value={period} onChange={(e) => setPeriod(e.target.value)}>{periods().map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select>
    </>
  );
  return (
    <>
      <button type="button" className="btn btn--pri" onClick={() => setOpen(true)}><Icon name="download" size={16} /> Download report</button>
      {open && (
        <Overlay kind="modal" wide label="Download report" onClose={close}>
          {!kind ? (
            <>
              <div className="modal__h"><div><span className="eyebrow">{name} · {store}</span><h2>Download report</h2></div>{select}<CloseX onClick={close} /></div>
              <div className="modal__b">
                <div className="rchoose">
                  <button type="button" className="rcard" onClick={() => setKind("company")}>
                    <span className="rcard__i" style={{ background: "var(--blue-soft)", color: "var(--blue)" }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 9h4a1 1 0 0 1 1 1v11M8 8h3M8 12h3M8 16h3M3 21h18" /></svg></span>
                    <h3>Company report</h3><p>For the office. Everything about this client in one file.</p>
                    <ul><li>Account, password, VPS and dates</li><li>Allocated budget, company expense and remaining budget</li><li>Fulfilled orders with expense, tracking, source and card</li><li>Daily work, refunds and remarks</li><li className="no">No client cost, platform amount or profit</li></ul>
                  </button>
                  <button type="button" className="rcard" onClick={() => setKind("client")}>
                    <span className="rcard__i" style={{ background: "var(--orange-soft)", color: "var(--orange)" }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg></span>
                    <h3>Client report</h3><p>To send to the client.</p>
                    <ul><li>Client details, email and password</li><li>Products listed and orders fulfilled</li><li>Date-wise orders: client cost, platform amount, delivery status, profit and remarks</li><li className="no">No order source, card or company expense</li></ul>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="modal__h">
                <button type="button" className="btn btn--sm" onClick={() => { setKind(null); setReport(null); }}>‹ Back</button>
                <div><span className="eyebrow">Preview</span><h2>{kind === "company" ? "Company report" : "Client report"}</h2></div>
                {select}
                <a className="btn btn--pri" href={`/api/report?client=${clientId}&kind=${kind}&period=${period}`} download aria-disabled={!report}><Icon name="download" size={16} /> Download PDF</a>
                <CloseX onClick={close} />
              </div>
              <div className="modal__b">
                {err && <div className="err">{err}</div>}
                {pending && !report && <div className="empty">Preparing the report…</div>}
                {report && <div style={{ opacity: pending ? .55 : 1, transition: "opacity .15s" }}><Preview r={report} /></div>}
              </div>
            </>
          )}
        </Overlay>
      )}
    </>
  );
}
