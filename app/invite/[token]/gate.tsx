"use client";

import { useState, useTransition } from "react";
import { openInvite } from "@/app/actions/auth";
import { InviteForm } from "./form";

// Step 1 shows only a button; pressing it uses up the link and shows the form here, in this tab only.
export function InviteGate({ token, reset, roleLabel, email, userName }: { token: string; reset: boolean; roleLabel: string; email: string; userName?: string }) {
  const [opened, setOpened] = useState(false);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();

  if (opened)
    return reset ? (
      <>
        <div style={{ display: "grid", gap: 6 }}><h1>Set a new password</h1><p className="muted">For {userName}. You will be signed out on every other device. Do not close or reload this page.</p></div>
        <InviteForm token={token} reset />
      </>
    ) : (
      <>
        <div style={{ display: "grid", gap: 6 }}>
          <h1>Create your account</h1>
          <p className="muted">You have been invited as <b>{roleLabel}</b>. This link is now used up, so finish here and do not reload the page. After this you sign in with your email and password from any device.</p>
        </div>
        <InviteForm token={token} email={email} />
      </>
    );

  return (
    <>
      <div style={{ display: "grid", gap: 6 }}>
        <h1>{reset ? "Reset your password" : "You have been invited"}</h1>
        <p className="muted">
          This link works only once. When you press the button it expires, and the form opens on this page only, so open it on the phone or
          computer you are using now.
        </p>
      </div>
      {err && <div className="err" role="alert">{err}</div>}
      <button
        type="button"
        className="btn btn--pri btn--block"
        disabled={pending || !!err}
        onClick={() =>
          start(async () => {
            const r = await openInvite(token);
            if (r.ok) setOpened(true);
            else setErr(r.error);
          })
        }
      >
        {pending ? "Opening…" : "Open invite"}
      </button>
    </>
  );
}
