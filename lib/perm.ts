// Who may do what. Every server action and page checks these; the UI only hides
// controls as a convenience.
import type { Role } from "./config";

const RANK: Record<Role, number> = { team: 1, manager: 2, admin: 3, owner: 4, developer: 5 };
export type Who = { id: number; role: Role };

export const can = {
  /** Add clients and edit their details (which platform, store, account login). */
  manageClients: (u: Who) => RANK[u.role] >= 2,
  /** Delete a client with all its work. */
  deleteClients: (u: Who) => RANK[u.role] >= 3,
  /** See client store passwords and VPS logins. Account Managers enter them, so they see them too. */
  seeSecrets: (u: Who) => RANK[u.role] >= 2,
  /** Clear a whole day or delete someone else's remark. */
  moderate: (u: Who) => RANK[u.role] >= 3,
  /** Make invite links. Team members and Account Managers never can. */
  invite: (u: Who) => RANK[u.role] >= 3,
  /** Change roles, turn accounts off, reset links, see every link. */
  manageTeam: (u: Who) => RANK[u.role] >= 4,
  viewActivity: (u: Who) => RANK[u.role] >= 4,
  /** Only the owner hands ownership on; the developer can also appoint one. */
  transferOwnership: (u: Who) => u.role === "owner" || u.role === "developer",
};

/** Roles that can be given out (by invite or role change). */
export type GivenRole = "admin" | "manager" | "team";
export const isGivenRole = (r: string): r is GivenRole => r === "admin" || r === "manager" || r === "team";

/** Roles a person may hand out with an invite link: an Admin can bring in Account Managers and Team members. */
export function inviteRoles(u: Who): GivenRole[] {
  if (RANK[u.role] >= 4) return ["admin", "manager", "team"];
  if (RANK[u.role] >= 3) return ["manager", "team"];
  return [];
}

/** Whether actor may change target's account (role, on/off, reset link). Nobody edits themselves here. */
export function canManageUser(actor: Who, target: Who): boolean {
  if (actor.id === target.id) return false;
  if (target.role === "developer") return false;
  if (actor.role === "developer") return true;
  if (actor.role === "owner") return isGivenRole(target.role);
  return false;
}
