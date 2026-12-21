"use client";

import { useActionState } from "react";
import { acceptInvite } from "@/app/actions/auth";

export function InviteForm({ token, email = "", reset = false }: { token: string; email?: string; reset?: boolean }) {
  const [state, action, pending] = useActionState(acceptInvite, undefined);
  return (
    <form action={action}>
      <input type="hidden" name="token" value={token} />
      {state?.error && <div className="err" role="alert">{state.error}</div>}
      {!reset && (
        <>
          <div className="f"><label htmlFor="name">Your name</label><input id="name" name="name" required maxLength={60} defaultValue={state?.fields?.name} autoFocus autoComplete="name" /></div>
          <div className="f"><label htmlFor="email">Email</label><input id="email" name="email" type="email" required defaultValue={state?.fields?.email || email} readOnly={!!email} autoComplete="username" />{email && <small>This invite is for this email address.</small>}</div>
        </>
      )}
      <div className="f"><label htmlFor="password">{reset ? "New password" : "Password"}</label><input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" autoFocus={reset} /><small>At least 10 characters, with letters and a number.</small></div>
      <div className="f"><label htmlFor="confirm">Repeat password</label><input id="confirm" name="confirm" type="password" required autoComplete="new-password" /></div>
      <button className="btn btn--pri btn--block" disabled={pending}>{pending ? "Saving…" : reset ? "Save password and sign in" : "Create account"}</button>
    </form>
  );
}
