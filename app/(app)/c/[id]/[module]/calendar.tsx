"use client";

import { submitWith } from "@/components/submit";
import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { DayEntry, OrderRow, RefundRow } from "@/lib/data";
import { DELIVERY, MODULES, REFUND_STATUS, SOURCES, type ModuleId } from "@/lib/config";
import { centsToInput, daysInMonth, fmtDay, fmtStamp, fmtWeekday, money, parseDate } from "@/lib/format";
import { clearDay, deleteOrder, deleteRefund, saveDay, saveOrder, saveRefund } from "@/app/actions/work";
import { Overlay, CloseX } from "@/components/overlay";
import { DeliveryChip, RefundChip } from "@/components/ui";
import { useToast } from "@/components/toast";

type Props = { clientId: number; clientName: string; module: ModuleId; month: string; today: string; entries: DayEntry[]; orders: OrderRow[]; refunds: RefundRow[]; moderator: boolean };

export function CalendarView(p: Props) {
  const [open, setOpen] = useState<{ date: string; focusOrders: boolean } | null>(null);
  const byDate = useMemo(() => new Map(p.entries.map((e) => [e.date, e])), [p.entries]);
  const refByDate = useMemo(() => { const m = new Map<string, RefundRow[]>(); for (const r of p.refunds) m.set(r.date, [...(m.get(r.date) || []), r]); return m; }, [p.refunds]);
  const n = daysInMonth(p.month), first = parseDate(p.month + "-01").getUTCDay();
  const cells: ReactNode[] = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="cal__wd">{d}</div>);
  for (let i = 0; i < first; i++) cells.push(<div key={"pad" + i} className="day day--pad" aria-hidden="true" />);
  for (let d = 1; d <= n; d++) {
    const date = `${p.month}-${String(d).padStart(2, "0")}`, e = byDate.get(date), future = date > p.today;
    let body: ReactNode = null;
    if (p.module === "orders" && e) {
      const rem = Math.max(0, (e.received ?? 0) - (e.fulfilled ?? 0));
      body = (
        <div className="ord">
          <span>Received <b>{e.received ?? 0}</b></span>
          <span className="ful" role="button" tabIndex={0} onClick={(ev) => { ev.stopPropagation(); setOpen({ date, focusOrders: true }); }} onKeyDown={(ev) => { if (ev.key === "Enter") { ev.stopPropagation(); setOpen({ date, focusOrders: true }); } }}>Fulfilled <b>{e.fulfilled ?? 0}</b></span>
          <span className={`rem ${rem ? "" : "zero"}`}>Remaining <b>{rem}</b></span>
        </div>
      );
    } else if (p.module === "refunds") {
      const list = refByDate.get(date) || [];
      if (list.length) body = <><div className="day__big">{list.length}<small>refund{list.length > 1 ? "s" : ""}</small></div><div className="ref">{money(list.reduce((a, r) => a + r.amount_cents, 0))}</div></>;
      if (e?.note) body = <>{body}<div className="day__note">{e.note}</div></>;
    } else if (e) {
      body = <><div className="day__big">{e.count ?? 0}<small>{MODULES[p.module].unit}</small></div>{e.note && <div className="day__note">{e.note}</div>}</>;
    }
    if (!body && !future && p.module !== "refunds") body = <div className="day__miss">No update</div>;
    const by = e?.updated_by_name;
    const cls = `day ${future ? "day--future" : "day--open"} ${date === p.today ? "day--today" : ""}`;
    const inner = <><div className="day__top"><span className="day__n">{d}</span><span className="day__wd">{fmtWeekday(date)}</span>{by && <span className="day__by">{by}</span>}</div>{body}</>;
    cells.push(future
      ? <div key={date} className={cls}>{inner}</div>
      : <div key={date} className={cls} role="button" tabIndex={0} aria-label={fmtDay(date)} onClick={() => setOpen({ date, focusOrders: false })} onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); setOpen({ date, focusOrders: false }); } }}>{inner}</div>);
  }
  return (
    <>
      <div className="cal">{cells}</div>
      <div className="legend">
        {p.module === "orders" ? <><span>Click a day to enter numbers. Click <b style={{ color: "var(--good)" }}>Fulfilled</b> to see each order.</span><span>Remaining = Received − Fulfilled</span></> : <span>Click today or any past day to add or change the update. Future days are locked.</span>}
      </div>
      {open && <DayDrawer {...p} date={open.date} focusOrders={open.focusOrders} entry={byDate.get(open.date)} dayOrders={p.orders.filter((o) => o.date === open.date)} dayRefunds={refByDate.get(open.date) || []} onClose={() => setOpen(null)} />}
    </>
  );
}

function DayDrawer(p: Props & { date: string; focusOrders: boolean; entry?: DayEntry; dayOrders: OrderRow[]; dayRefunds: RefundRow[]; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [rec, setRec] = useState(String(p.entry?.received ?? ""));
  const [ful, setFul] = useState(String(p.entry?.fulfilled ?? ""));
  const e = p.entry;
  const mod = p.module;
  // Adding an order can raise the day's fulfilled number on the server; show the new value.
  useEffect(() => { setFul(String(p.entry?.fulfilled ?? "")); setRec(String(p.entry?.received ?? "")); }, [p.entry?.fulfilled, p.entry?.received]);

  const save = (fd: FormData) => start(async () => {
    const r = await saveDay(fd);
    if (!r.ok) return setErr(r.error);
    toast("Saved"); router.refresh(); p.onClose();
  });

  return (
    <Overlay label={`${MODULES[mod].name} for ${fmtDay(p.date)}`} onClose={p.onClose}>
      <div className="drawer__h">
        <div><span className="eyebrow">{MODULES[mod].name} · {p.clientName}</span><h2>{fmtDay(p.date)}</h2>
          <span className="meta">{e ? `Last saved by ${e.updated_by_name || "a removed account"} · ${fmtStamp(e.updated_at)}` : "Nothing saved for this day yet"}</span></div>
        <CloseX onClick={p.onClose} />
      </div>
      <div className="drawer__b">
        {err && <div className="err" role="alert">{err}</div>}
        <form id="dayForm" onSubmit={submitWith(save)} style={{ display: "grid", gap: 14 }}>
          <input type="hidden" name="client_id" value={p.clientId} />
          <input type="hidden" name="module" value={mod} />
          <input type="hidden" name="date" value={p.date} />
          {(mod === "listings" || mod === "replies") && <>
            <div className="f"><label htmlFor="d-count">{mod === "listings" ? "Listings added" : "Buyers replied to"}</label><input id="d-count" name="count" inputMode="numeric" pattern="\d*" defaultValue={e?.count ?? ""} autoFocus /></div>
            <div className="f"><label htmlFor="d-note">{mod === "listings" ? "What was done" : "Notes"}</label><textarea id="d-note" name="note" rows={4} maxLength={2000} defaultValue={e?.note} placeholder={mod === "listings" ? "e.g. Added 12 kitchen items, fixed 2 suppressed listings" : "e.g. 3 buyers asked for tracking"} /></div>
          </>}
          {mod === "orders" && (
            <div className="fr">
              <div className="f"><label htmlFor="d-rec">Received</label><input id="d-rec" name="received" inputMode="numeric" pattern="\d*" value={rec} onChange={(ev) => setRec(ev.target.value)} autoFocus={!p.focusOrders} /></div>
              <div className="f"><label htmlFor="d-ful">Fulfilled</label><input id="d-ful" name="fulfilled" inputMode="numeric" pattern="\d*" value={ful} onChange={(ev) => setFul(ev.target.value)} /></div>
              <div className="calc"><small>Remaining</small><b style={{ color: Math.max(0, (+rec || 0) - (+ful || 0)) ? "var(--warn)" : "var(--ink-3)" }}>{Math.max(0, (+rec || 0) - (+ful || 0))}</b></div>
            </div>
          )}
          {mod === "refunds" && <div className="f"><label htmlFor="d-note">Notes for the day</label><textarea id="d-note" name="note" rows={3} maxLength={2000} defaultValue={e?.note} placeholder="Anything else about refunds today" /></div>}
        </form>

        {mod === "orders" && <>
          <div className="sub"><h3>Fulfilled orders</h3><span className="muted small">{p.dayOrders.length} of {e?.fulfilled ?? 0} with details</span>{editing === null && <button type="button" className="btn btn--sm btn--pri" onClick={() => setEditing("new")} autoFocus={p.focusOrders}>+ Add order</button>}</div>
          {editing === "new" && <OrderForm {...p} onDone={() => setEditing(null)} />}
          <div className="items">
            {p.dayOrders.map((o) => editing === o.id ? <OrderForm key={o.id} {...p} order={o} onDone={() => setEditing(null)} /> : <OrderCard key={o.id} o={o} onEdit={() => setEditing(o.id)} onDelete={() => start(async () => { const r = await deleteOrder(o.id); if (!r.ok) return toast(r.error, true); toast("Order deleted"); router.refresh(); })} />)}
            {!p.dayOrders.length && editing !== "new" && <div className="muted small">No order details yet. Add each fulfilled order with its amounts, tracking number, source and card.</div>}
          </div>
        </>}

        {mod === "refunds" && <>
          <div className="sub"><h3>Refunds on this day</h3>{editing === null && <button type="button" className="btn btn--sm btn--pri" onClick={() => setEditing("new")}>+ Add refund</button>}</div>
          {editing === "new" && <RefundForm {...p} onDone={() => setEditing(null)} />}
          <div className="items">
            {p.dayRefunds.map((r) => editing === r.id ? <RefundForm key={r.id} {...p} refund={r} onDone={() => setEditing(null)} /> : (
              <div className="item" key={r.id}>
                <div className="item__t"><span className="muted small">Order</span><b>#{r.order_no}</b><RefundChip s={r.status} /><span className="amt" style={{ color: "var(--bad)" }}>{money(r.amount_cents)}</span></div>
                <dl><dt>Reason</dt><dd>{r.reason || "—"}</dd><dt>Saved by</dt><dd>{r.updated_by_name || "—"}</dd></dl>
                <div className="item__a"><button type="button" className="btn btn--sm" onClick={() => setEditing(r.id)}>Edit</button><button type="button" className="btn btn--sm btn--ghost btn--danger" onClick={() => start(async () => { const x = await deleteRefund(r.id); if (!x.ok) return toast(x.error, true); toast("Refund deleted"); router.refresh(); })}>Delete</button></div>
              </div>
            ))}
            {!p.dayRefunds.length && editing !== "new" && <div className="muted small">No refunds on this day.</div>}
          </div>
        </>}
      </div>
      <div className="drawer__f">
        {e && p.moderator && <button type="button" className="btn btn--ghost btn--danger" style={{ marginRight: "auto" }} disabled={pending} onClick={() => start(async () => { const r = await clearDay(p.clientId, mod, p.date); if (!r.ok) return setErr(r.error); toast("Day cleared"); router.refresh(); p.onClose(); })}>Clear day</button>}
        <button type="button" className="btn" onClick={p.onClose}>Close</button>
        <button type="submit" form="dayForm" className="btn btn--pri" disabled={pending}>{pending ? "Saving…" : "Save day"}</button>
      </div>
    </Overlay>
  );
}

/** Orders saved without a date (imported from a sheet). Editing one asks for its date and moves it onto the calendar. */
export function UndatedOrders({ clientId, orders, today }: { clientId: number; orders: OrderRow[]; today: string }) {
  const [editing, setEditing] = useState<number | null>(null);
  const [, start] = useTransition();
  const router = useRouter(), toast = useToast();
  const total = orders.reduce((a, o) => a + o.expense_cents, 0);
  return (
    <section className="panel" id="undated">
      <div className="panel__h"><h2>Orders without a date</h2><span className="muted small">{orders.length} order{orders.length === 1 ? "" : "s"} · {money(total)} company expense · open Edit to set the date</span></div>
      <div className="panel__b items undated">
        {orders.map((o) => editing === o.id
          ? <OrderForm key={o.id} clientId={clientId} date="" today={today} order={o} onDone={() => setEditing(null)} />
          : <OrderCard key={o.id} o={o} onEdit={() => setEditing(o.id)} onDelete={() => start(async () => { const r = await deleteOrder(o.id); if (!r.ok) return toast(r.error, true); toast("Order deleted"); router.refresh(); })} />)}
      </div>
    </section>
  );
}

function OrderCard({ o, onEdit, onDelete }: { o: OrderRow; onEdit: () => void; onDelete: () => void }) {
  const profit = o.platform_cents - o.client_cost_cents;
  return (
    <div className="item">
      <div className="item__t"><span className="muted small">Order</span><b>#{o.order_no}</b><DeliveryChip s={o.status} /></div>
      <div className="money4">
        <div><small>Company expense</small><b>{money(o.expense_cents)}</b></div>
        <div><small>Client cost</small><b>{money(o.client_cost_cents)}</b></div>
        <div><small>Platform amount</small><b>{money(o.platform_cents)}</b></div>
        <div className={profit < 0 ? "neg" : "pos"}><small>Profit</small><b>{money(profit)}</b></div>
      </div>
      <dl>
        <dt>Tracking number</dt><dd className="num">{o.tracking || "—"}</dd>
        <dt>Delivery status</dt><dd>{o.status || "—"}</dd>
        <dt>Order source</dt><dd>{o.source || "—"}</dd>
        <dt>Order card</dt><dd>{o.card || "—"}</dd>
        {o.remark && <><dt>Remarks</dt><dd style={{ wordBreak: "normal" }}>{o.remark}</dd></>}
      </dl>
      <div className="item__a"><button type="button" className="btn btn--sm" onClick={onEdit}>Edit</button><button type="button" className="btn btn--sm btn--ghost btn--danger" onClick={onDelete}>Delete</button></div>
    </div>
  );
}

function OrderForm(p: { clientId: number; date: string; today?: string; order?: OrderRow; onDone: () => void }) {
  const router = useRouter(), toast = useToast();
  const [err, setErr] = useState(""), [pending, start] = useTransition();
  const o = p.order;
  const [cc, setCc] = useState(centsToInput(o?.client_cost_cents)), [pl, setPl] = useState(centsToInput(o?.platform_cents));
  const profit = Math.round(((+pl || 0) - (+cc || 0)) * 100);
  return (
    <form className="itemform" onSubmit={submitWith((fd) => start(async () => { const r = await saveOrder(fd); if (!r.ok) return setErr(r.error); toast("Order saved"); router.refresh(); p.onDone(); }))}>
      <h3>{o ? "Edit order" : "Add fulfilled order"}</h3>
      {err && <div className="err" role="alert">{err}</div>}
      <input type="hidden" name="id" value={o?.id ?? ""} /><input type="hidden" name="client_id" value={p.clientId} />{p.date && <input type="hidden" name="date" value={p.date} />}
      {!p.date && <div className="f"><label htmlFor="o-date">Order date</label><input id="o-date" name="date" type="date" required max={p.today} /><small>Saving puts this order on that day in the calendar.</small></div>}
      <div className="f"><label htmlFor="o-no">Order number</label><input id="o-no" name="order_no" required maxLength={60} defaultValue={o?.order_no} autoFocus /></div>
      <div className="fr">
        <div className="f"><label htmlFor="o-exp">Company expense ($)</label><input id="o-exp" name="expense" inputMode="decimal" placeholder="0.00" defaultValue={centsToInput(o?.expense_cents)} required /></div>
        <div className="f"><label htmlFor="o-cc">Client cost ($)</label><input id="o-cc" name="client_cost" inputMode="decimal" placeholder="0.00" value={cc} onChange={(e) => setCc(e.target.value)} /></div>
      </div>
      <div className="fr">
        <div className="f"><label htmlFor="o-pl">Platform amount ($)</label><input id="o-pl" name="platform" inputMode="decimal" placeholder="0.00" value={pl} onChange={(e) => setPl(e.target.value)} /></div>
        <div className="calc"><small>Profit (Platform − Client cost)</small><b style={{ color: profit < 0 ? "var(--bad)" : "var(--good)" }}>{money(profit)}</b></div>
      </div>
      <div className="f"><label htmlFor="o-tr">Tracking number</label><input id="o-tr" name="tracking" maxLength={80} defaultValue={o?.tracking} /></div>
      <div className="fr">
        <div className="f"><label htmlFor="o-st">Delivery status</label><select id="o-st" name="status" defaultValue={o ? o.status : "Shipped"}><option value="">Not set</option>{DELIVERY.map((s) => <option key={s}>{s}</option>)}</select></div>
        <div className="f"><label htmlFor="o-src">Order source</label><input id="o-src" name="source" list="o-src-list" maxLength={60} defaultValue={o?.source} placeholder="Where it was bought" /><datalist id="o-src-list">{SOURCES.map((s) => <option key={s} value={s} />)}</datalist></div>
      </div>
      <div className="f"><label htmlFor="o-card">Order card</label><input id="o-card" name="card" maxLength={40} defaultValue={o?.card} placeholder="e.g. Visa ••4821" /><small>Card name and last 4 digits only. Full card numbers are refused.</small></div>
      <div className="f"><label htmlFor="o-rm">Remarks</label><input id="o-rm" name="remark" maxLength={300} defaultValue={o?.remark} placeholder="Optional note about this order" /></div>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}><button type="button" className="btn" onClick={p.onDone}>Cancel</button><button className="btn btn--pri" disabled={pending}>{pending ? "Saving…" : o ? "Save order" : "Add order"}</button></div>
    </form>
  );
}

function RefundForm(p: { clientId: number; date: string; refund?: RefundRow; onDone: () => void }) {
  const router = useRouter(), toast = useToast();
  const [err, setErr] = useState(""), [pending, start] = useTransition();
  const r = p.refund;
  return (
    <form className="itemform" onSubmit={submitWith((fd) => start(async () => { const x = await saveRefund(fd); if (!x.ok) return setErr(x.error); toast("Refund saved"); router.refresh(); p.onDone(); }))}>
      <h3>{r ? "Edit refund" : "Add refund"}</h3>
      {err && <div className="err" role="alert">{err}</div>}
      <input type="hidden" name="id" value={r?.id ?? ""} /><input type="hidden" name="client_id" value={p.clientId} /><input type="hidden" name="date" value={p.date} />
      <div className="fr">
        <div className="f"><label htmlFor="r-no">Order number</label><input id="r-no" name="order_no" required maxLength={60} defaultValue={r?.order_no} autoFocus /></div>
        <div className="f"><label htmlFor="r-amt">Refund amount ($)</label><input id="r-amt" name="amount" inputMode="decimal" placeholder="0.00" required defaultValue={centsToInput(r?.amount_cents)} /></div>
      </div>
      <div className="fr">
        <div className="f"><label htmlFor="r-rs">Reason</label><input id="r-rs" name="reason" maxLength={200} defaultValue={r?.reason} placeholder="e.g. Item damaged" /></div>
        <div className="f"><label htmlFor="r-st">Status</label><select id="r-st" name="status" defaultValue={r?.status ?? "Requested"}>{REFUND_STATUS.map((s) => <option key={s}>{s}</option>)}</select></div>
      </div>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}><button type="button" className="btn" onClick={p.onDone}>Cancel</button><button className="btn btn--pri" disabled={pending}>{pending ? "Saving…" : r ? "Save refund" : "Add refund"}</button></div>
    </form>
  );
}
