// Who may do what. Every server action and page checks these; the UI only hides
// controls as a convenience.
import type { Role } from "./config";

const RANK: Record<Role, number> = { team: 1, admin: 2, owner: 3, developer: 4 };
export type Who = { id: number; role: Role };

export const can = {
  /** Add, edit and delete clients. */
  manageClients: (u: Who) => RANK[u.role] >= 2,
  /** See client store passwords and VPS logins. */
  seeSecrets: (u: Who) => RANK[u.role] >= 2,
  /** Clear a whole day or delete someone else's remark. */
  moderate: (u: Who) => RANK[u.role] >= 2,
  /** Invite people, change roles, turn accounts off. */
  manageTeam: (u: Who) => RANK[u.role] >= 3,
  viewActivity: (u: Who) => RANK[u.role] >= 3,
  /** Only the owner hands ownership on; the developer can also appoint one. */
  transferOwnership: (u: Who) => u.role === "owner" || u.role === "developer",
};

/** Whether actor may change target's account (role, on/off, reset link). Nobody edits themselves here. */
export function canManageUser(actor: Who, target: Who): boolean {
  if (actor.id === target.id) return false;
  if (target.role === "developer") return false;
  if (actor.role === "developer") return true;
  if (actor.role === "owner") return target.role === "admin" || target.role === "team";
  return false;
}
