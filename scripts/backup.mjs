// Saves every table of the online database to backups/ops-<date>.json on this computer.
// Needs .env.local (vercel env pull). Client passwords stay encrypted in the file; keep the
// OPS_SECRET_KEY somewhere private too, or they cannot be read after a restore.
//   npm run backup
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { db } from "../lib/db.ts";

const TABLES = ["users", "invites", "clients", "day_entries", "orders", "refunds", "remarks", "audit"];
const out = { made: new Date().toISOString(), tables: {} };
for (const t of TABLES) out.tables[t] = await db.all(`SELECT * FROM ${t}`);
const dir = path.join(process.cwd(), "backups");
mkdirSync(dir, { recursive: true });
const file = path.join(dir, `ops-${out.made.replace(/[:T]/g, "-").slice(0, 16)}.json`);
writeFileSync(file, JSON.stringify(out, null, 1));
console.log(`\n  ✔ Backup written: ${file}\n    ${TABLES.map((t) => `${t}: ${out.tables[t].length}`).join(", ")}\n`);
process.exit(0);
