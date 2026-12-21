import { db, nowIso } from "./db";

/** Writes one line to the activity log. Never stores passwords or tokens. */
export async function audit(userId: number | null, action: string, target = "", detail = "") {
  await db.run("INSERT INTO audit (at, user_id, action, target, detail) VALUES (?,?,?,?,?)", [nowIso(), userId, action, target.slice(0, 200), detail.slice(0, 500)]);
}
