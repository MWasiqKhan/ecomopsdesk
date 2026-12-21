import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { AuthSide } from "@/components/auth-side";
import { LoginForm } from "./form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await currentUser()) redirect("/");
  return (
    <div className="auth">
      <AuthSide />
      <div className="auth__main">
        <div className="auth__card">
          <div style={{ display: "grid", gap: 6 }}>
            <h1>Sign in</h1>
            <p className="muted">Use the email and password you set when you accepted your invite.</p>
          </div>
          <LoginForm />
          <p className="muted small">New here? You need an invite link from the owner. There is no public sign-up.</p>
        </div>
      </div>
    </div>
  );
}
