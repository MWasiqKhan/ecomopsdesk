"use client";

import { useActionState } from "react";
import { login } from "@/app/actions/auth";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action}>
      {state?.error && <div className="err" role="alert">{state.error}</div>}
      <div className="f"><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="username" required defaultValue={state?.fields?.email} autoFocus /></div>
      <div className="f"><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required /></div>
      <button className="btn btn--pri btn--block" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
