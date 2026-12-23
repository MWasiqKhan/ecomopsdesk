// Database access. In production the data lives in Neon Postgres (OPS_DATABASE_URL, or DATABASE_URL
// from the Vercel Marketplace integration). For local testing only, DATABASE_URL="pglite:<folder>" runs an
// in-process Postgres instead. Queries are written with "?" placeholders; they are numbered for
// Postgres here. Kept free of app imports so the command-line scripts in /scripts can load it too.
import { neon, neonConfig, Pool } from "@neondatabase/serverless";

export type Row = Record<string, unknown>;
export interface Q {
  all<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T = Row>(sql: string, params?: unknown[]): Promise<T | null>;
  run(sql: string, params?: unknown[]): Promise<number>; // rows changed
}

const SCHEMA_VERSION = 4;
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,                 -- always stored in lower case
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('developer','owner','admin','manager','team')),
    active INTEGER NOT NULL DEFAULT 1,
    invited_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    last_login_at TEXT
  );
  -- There can only ever be one owner. The database itself refuses a second one.
  CREATE UNIQUE INDEX IF NOT EXISTS users_one_owner ON users(role) WHERE role = 'owner';

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,                        -- SHA-256 of the cookie token, never the token itself
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    ip TEXT,
    user_agent TEXT
  );
  CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

  CREATE TABLE IF NOT EXISTS invites (
    id SERIAL PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL CHECK (kind IN ('invite','reset')),
    role TEXT CHECK (role IN ('admin','manager','team')),
    email TEXT,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    note TEXT NOT NULL DEFAULT '',
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    used_by INTEGER REFERENCES users(id),
    revoked_at TEXT
  );
  -- v2: a link belongs to the first browser that opens it (open_key = SHA-256 of that browser's cookie)
  ALTER TABLE invites ADD COLUMN IF NOT EXISTS opened_at TEXT;
  ALTER TABLE invites ADD COLUMN IF NOT EXISTS open_key TEXT;
  -- v3: Account Manager role (adds and edits clients)
  ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
  ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('developer','owner','admin','manager','team'));
  ALTER TABLE invites DROP CONSTRAINT IF EXISTS invites_role_check;
  ALTER TABLE invites ADD CONSTRAINT invites_role_check CHECK (role IN ('admin','manager','team'));
  -- v4: orders imported from a sheet may have no date yet
  ALTER TABLE orders ALTER COLUMN date DROP NOT NULL;

  CREATE TABLE IF NOT EXISTS login_attempts (
    key TEXT PRIMARY KEY,
    fails INTEGER NOT NULL,
    first_at TEXT NOT NULL,
    locked_until TEXT
  );

  CREATE TABLE IF NOT EXISTS clients (
    id SERIAL PRIMARY KEY,
    brand TEXT NOT NULL,
    platform TEXT NOT NULL,
    name TEXT NOT NULL,
    store TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    password_enc TEXT NOT NULL DEFAULT '',      -- AES-256-GCM with OPS_SECRET_KEY
    link TEXT NOT NULL DEFAULT '',
    vps_name TEXT NOT NULL DEFAULT '',
    vps_ip TEXT NOT NULL DEFAULT '',
    vps_location TEXT NOT NULL DEFAULT '',
    vps_login_enc TEXT NOT NULL DEFAULT '',
    reg_date TEXT,
    active_date TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('active','pending','paused')),
    manager_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    client_budget_cents INTEGER NOT NULL DEFAULT 0,
    company_budget_cents INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS clients_brand_platform ON clients(brand, platform);

  CREATE TABLE IF NOT EXISTS day_entries (
    client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    module TEXT NOT NULL CHECK (module IN ('listings','orders','replies','refunds')),
    date TEXT NOT NULL,
    count INTEGER,
    received INTEGER,
    fulfilled INTEGER,
    note TEXT NOT NULL DEFAULT '',
    updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (client_id, module, date)
  );

  CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY,
    client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    order_no TEXT NOT NULL,
    expense_cents INTEGER NOT NULL DEFAULT 0,
    client_cost_cents INTEGER NOT NULL DEFAULT 0,
    platform_cents INTEGER NOT NULL DEFAULT 0,
    tracking TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Shipped',
    source TEXT NOT NULL DEFAULT '',
    card TEXT NOT NULL DEFAULT '',
    remark TEXT NOT NULL DEFAULT '',
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS orders_client_date ON orders(client_id, date);

  CREATE TABLE IF NOT EXISTS refunds (
    id SERIAL PRIMARY KEY,
    client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    order_no TEXT NOT NULL,
    amount_cents INTEGER NOT NULL DEFAULT 0,
    reason TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Requested',
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL,
    updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS refunds_client_date ON refunds(client_id, date);

  CREATE TABLE IF NOT EXISTS remarks (
    id SERIAL PRIMARY KEY,
    client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    text TEXT NOT NULL,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS remarks_client ON remarks(client_id, date);

  CREATE TABLE IF NOT EXISTS audit (
    id SERIAL PRIMARY KEY,
    at TEXT NOT NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    target TEXT NOT NULL DEFAULT '',
    detail TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX IF NOT EXISTS audit_at ON audit(at);
`;

/** "a = ? AND b = ?" → "a = $1 AND b = $2" */
const numbered = (sql: string) => { let i = 0; return sql.replace(/\?/g, () => "$" + ++i); };

type Driver = {
  query(sql: string, params: unknown[]): Promise<{ rows: Row[]; count: number }>;
  transaction<T>(fn: (q: Q) => Promise<T>): Promise<T>;
  exec(sql: string): Promise<void>;
};

const qOf = (query: Driver["query"]): Q => ({
  all: async <T,>(s: string, p: unknown[] = []) => (await query(numbered(s), p)).rows as T[],
  get: async <T,>(s: string, p: unknown[] = []) => ((await query(numbered(s), p)).rows[0] as T) ?? null,
  run: async (s: string, p: unknown[] = []) => (await query(numbered(s), p)).count,
});

async function neonDriver(url: string): Promise<Driver> {
  if (typeof WebSocket !== "undefined") neonConfig.webSocketConstructor = WebSocket;
  const http = neon(url, { fullResults: true });
  return {
    async query(s, p) { const r = await http.query(s, p); return { rows: r.rows as Row[], count: r.rowCount ?? 0 }; },
    async transaction(fn) {
      // A short-lived pool per transaction keeps serverless functions from holding sockets open.
      const pool = new Pool({ connectionString: url });
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        const out = await fn(qOf(async (s, p) => { const r = await c.query(s, p); return { rows: r.rows as Row[], count: r.rowCount ?? 0 }; }));
        await c.query("COMMIT");
        return out;
      } catch (err) {
        await c.query("ROLLBACK").catch(() => {});
        throw err;
      } finally {
        c.release();
        await pool.end();
      }
    },
    async exec(s) { const pool = new Pool({ connectionString: url }); try { await pool.query(s); } finally { await pool.end(); } },
  };
}

async function pgliteDriver(dir: string): Promise<Driver> {
  const name = "@electric-sql/pglite"; // test-only dependency; never bundled
  const { PGlite } = await import(/* turbopackIgnore: true */ /* webpackIgnore: true */ name);
  const pg = new PGlite(dir);
  let chain: Promise<unknown> = Promise.resolve(); // PGlite runs one transaction at a time
  const wrap = (r: { rows: Row[]; affectedRows?: number }) => ({ rows: r.rows, count: r.affectedRows ?? r.rows.length });
  return {
    async query(s, p) { await chain; return wrap(await pg.query(s, p)); },
    transaction(fn) {
      const run = chain.then(() => pg.transaction((t: { query: (s: string, p: unknown[]) => Promise<{ rows: Row[]; affectedRows?: number }> }) => fn(qOf(async (s, p) => wrap(await t.query(s, p))))));
      chain = run.catch(() => {});
      return run as never;
    },
    async exec(s) { await chain; await pg.exec(s); },
  };
}

const g = globalThis as unknown as { __opsDriver?: Promise<Driver> };

async function driver(): Promise<Driver> {
  if (!g.__opsDriver) {
    g.__opsDriver = (async () => {
      // OPS_DATABASE_URL picks the database explicitly when a project has more than one connected.
      const url = process.env.OPS_DATABASE_URL || process.env.DATABASE_URL || process.env.POSTGRES_URL;
      if (!url) throw new Error("No database is set. Add OPS_DATABASE_URL (or connect Neon so DATABASE_URL exists) in the Vercel project, then run: vercel env pull .env.local");
      const d = url.startsWith("pglite:") ? await pgliteDriver(url.slice(7)) : await neonDriver(url);
      await migrate(d);
      return d;
    })();
    g.__opsDriver.catch(() => { g.__opsDriver = undefined; });
  }
  return g.__opsDriver;
}

async function migrate(d: Driver) {
  await d.exec("CREATE TABLE IF NOT EXISTS ops_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  const r = await d.query("SELECT value FROM ops_meta WHERE key = 'schema_version'", []);
  if (Number(r.rows[0]?.value || 0) >= SCHEMA_VERSION) return;
  await d.transaction(async (q) => {
    await q.run("SELECT pg_advisory_xact_lock(7311)"); // one migration at a time across instances
    const again = await q.get<{ value: string }>("SELECT value FROM ops_meta WHERE key = 'schema_version'");
    if (Number(again?.value || 0) >= SCHEMA_VERSION) return;
    const statements = SCHEMA.replace(/^\s*--.*$/gm, "").split(";").map((s) => s.trim()).filter(Boolean);
    for (const stmt of statements) await q.run(stmt);
    await q.run("INSERT INTO ops_meta (key, value) VALUES ('schema_version', ?) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [String(SCHEMA_VERSION)]);
  });
}

/** Run one query: db.all / db.get / db.run */
export const db: Q = qOf((s, p) => driver().then((d) => d.query(s, p)));

/** Runs fn inside one transaction; any throw rolls everything back. */
export async function tx<T>(fn: (q: Q) => Promise<T>): Promise<T> {
  return (await driver()).transaction(fn);
}

export async function closeDb() {
  g.__opsDriver = undefined;
}

export const nowIso = () => new Date().toISOString();
