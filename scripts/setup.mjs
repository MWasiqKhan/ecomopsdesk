// Creates the developer account in the online database. Run once from your computer after
// `vercel env pull .env.local` (so DATABASE_URL and OPS_SECRET_KEY are available):
//   npm run setup -- --name "Your Name" --email you@example.com --password "a long password 123"
// The developer has every right, including appointing the owner. Developer accounts can only
// be made here, never from the website.
import { db, nowIso } from "../lib/db.ts";
import { hashPassword, passwordProblem, encrypt } from "../lib/crypto.ts";
import { args, fail } from "./_args.mjs";

const a = args();
const name = (a.name || "").trim(), email = (a.email || "").trim().toLowerCase(), password = a.password || "";
if (!name || !email || !password) fail('Usage: npm run setup -- --name "Your Name" --email you@example.com --password "your password"');
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("That email address is not valid.");
const p = passwordProblem(password);
if (p) fail(p);
try { encrypt("check"); } catch (e) { fail(e.message + "  Make one with: npm run new-key"); }

const dev = await db.get("SELECT email FROM users WHERE role = 'developer'");
if (dev) fail(`A developer account already exists (${dev.email}). To change its password run: npm run reset-password -- --email ${dev.email} --password "new password"`);
if (await db.get("SELECT 1 FROM users WHERE email = ?", [email])) fail("Someone already uses this email.");
const u = await db.get("INSERT INTO users (name, email, password_hash, role, active, created_at) VALUES (?,?,?,'developer',1,?) RETURNING id", [name, email, hashPassword(password), nowIso()]);
await db.run("INSERT INTO audit (at, user_id, action, target) VALUES (?,?,?,?)", [nowIso(), u.id, "developer account created from the command line", email]);
console.log(`\n  ✔ Developer account created for ${name} <${email}>\n    Next: open the app, sign in, invite people from "Team & access" and appoint the owner.\n`);
process.exit(0);
