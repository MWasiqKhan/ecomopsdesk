import { requireUser } from "@/lib/auth";
import { can } from "@/lib/perm";
import { TopBar } from "@/components/shell";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  return (
    <>
      <TopBar user={{ name: user.name, email: user.email, role: user.role }} showTeam={can.invite(user)} showActivity={can.viewActivity(user)} />
      <main className="wrap">{children}</main>
    </>
  );
}
