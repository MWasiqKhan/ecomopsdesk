// Sets a new password for any account (for example if the developer or the owner is locked out).
// Signs that account out everywhere and clears sign-in locks. Needs .env.local (vercel env pull).
//   npm run reset-password -- --email someone@example.com --password "new password 123"
import { db, nowIso } from "../lib/db.ts";
import { hashPassword, passwordProblem } from "../lib/crypto.ts";
import { args, fail } from "./_args.mjs";

const a = args();
const email = (a.email || "").trim().toLowerCase(), password = a.password || "";
if (!email || !password) fail('Usage: npm run reset-password -- --email someone@example.com --password "new password"');
const p = passwordProblem(password);
if (p) fail(p);
const u = await db.get("SELECT id, name FROM users WHERE email = ?", [email]);
if (!u) fail("No account uses this email.");
await db.run("UPDATE users SET password_hash = ?, active = 1 WHERE id = ?", [hashPassword(password), u.id]);
await db.run("DELETE FROM sessions WHERE user_id = ?", [u.id]);
await db.run("DELETE FROM login_attempts WHERE key = ?", ["email:" + email]);
await db.run("INSERT INTO audit (at, user_id, action, target) VALUES (?,?,?,?)", [nowIso(), u.id, "password reset from the command line", email]);
console.log(`\n  ✔ New password set for ${u.name} <${email}>. They were signed out everywhere.\n`);
process.exit(0);
