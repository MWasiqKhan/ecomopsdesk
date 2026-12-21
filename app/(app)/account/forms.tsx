"use client";

import { submitWith } from "@/components/submit";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { changeMyPassword, signOutOtherSessions } from "@/app/actions/team";
import { useToast } from "@/components/toast";

export function PasswordForm() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();
  return (
    <section className="panel">
      <div className="panel__h"><h2>Change password</h2></div>
      <form ref={form} className="panel__b" style={{ display: "grid", gap: 12 }} onSubmit={submitWith((fd) => start(async () => {
        const r = await changeMyPassword(fd);
        setMsg(r.ok ? { ok: true, text: r.message || "Password changed." } : { ok: false, text: r.error });
        if (r.ok) { form.current?.reset(); router.refresh(); }
      }))}>
        {msg && <div className={msg.ok ? "okmsg" : "err"} role="status">{msg.text}</div>}
        <div className="f"><label htmlFor="pw-cur">Current password</label><input id="pw-cur" name="current" type="password" required autoComplete="current-password" /></div>
        <div className="fr">
          <div className="f"><label htmlFor="pw-new">New password</label><input id="pw-new" name="next" type="password" required minLength={10} autoComplete="new-password" /></div>
          <div className="f"><label htmlFor="pw-rep">Repeat new password</label><input id="pw-rep" name="confirm" type="password" required autoComplete="new-password" /></div>
        </div>
        <small className="muted">At least 10 characters, with letters and a number. Your other devices will be signed out.</small>
        <div><button className="btn btn--pri" disabled={pending}>{pending ? "Saving…" : "Change password"}</button></div>
      </form>
    </section>
  );
}

export function SignOutOthers({ disabled }: { disabled: boolean }) {
  const [pending, start] = useTransition();
  const router = useRouter(), toast = useToast();
  return <button type="button" className="btn btn--sm" disabled={disabled || pending} onClick={() => start(async () => { const r = await signOutOtherSessions(); toast(r.ok ? r.message || "Done" : r.error, !r.ok); router.refresh(); })}>Sign out other devices</button>;
}
