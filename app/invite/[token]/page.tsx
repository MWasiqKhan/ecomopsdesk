import type { Metadata } from "next";
import Link from "next/link";
import { checkInvite } from "@/app/actions/auth";
import { AuthSide } from "@/components/auth-side";
import { ROLE_LABEL } from "@/lib/config";
import { InviteForm } from "./form";

export const metadata: Metadata = { title: "Accept invite" };

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const chk = await checkInvite(token);
  return (
    <div className="auth">
      <AuthSide />
      <div className="auth__main">
        <div className="auth__card">
          {!chk.ok ? (
            <>
              <h1>Link not usable</h1>
              <div className="err" role="alert">{chk.error}</div>
              <Link href="/login" className="btn">Go to sign in</Link>
            </>
          ) : chk.invite.kind === "reset" ? (
            <>
              <div style={{ display: "grid", gap: 6 }}><h1>Set a new password</h1><p className="muted">For {chk.userName}. You will be signed out on every other device.</p></div>
              <InviteForm token={token} reset />
            </>
          ) : (
            <>
              <div style={{ display: "grid", gap: 6 }}>
                <h1>Create your account</h1>
                <p className="muted">You have been invited as <b>{ROLE_LABEL[chk.invite.role!]}</b>. This link works once.</p>
              </div>
              <InviteForm token={token} email={chk.invite.email || ""} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
