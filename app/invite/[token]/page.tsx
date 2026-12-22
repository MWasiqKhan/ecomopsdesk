import type { Metadata } from "next";
import Link from "next/link";
import { checkInvite } from "@/app/actions/auth";
import { AuthSide } from "@/components/auth-side";
import { ROLE_LABEL } from "@/lib/config";
import { InviteGate } from "./gate";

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
          ) : (
            <InviteGate
              token={token}
              reset={chk.invite.kind === "reset"}
              roleLabel={chk.invite.role ? ROLE_LABEL[chk.invite.role] : ""}
              email={chk.invite.email || ""}
              userName={chk.userName}
            />
          )}
        </div>
      </div>
    </div>
  );
}
