// Password hashing (scrypt), token helpers and field encryption (AES-256-GCM).
// The encryption key is the OPS_SECRET_KEY environment variable (32 random bytes in base64),
// set once in the Vercel project. Keep a private copy: without it, stored client passwords
// cannot be read, and it must never change after clients are saved.
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

let key: Buffer | null = null;
function secretKey(): Buffer {
  if (key) return key;
  const raw = (process.env.OPS_SECRET_KEY || "").trim();
  if (!raw) throw new Error("OPS_SECRET_KEY is not set. Add it to the Vercel project's environment variables.");
  const k = Buffer.from(raw, "base64");
  if (k.length !== 32) throw new Error("OPS_SECRET_KEY must be 32 random bytes in base64 (44 characters).");
  key = k;
  return k;
}
export const newSecretKey = () => randomBytes(32).toString("base64");

export function encrypt(plain: string): string {
  if (!plain) return "";
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", secretKey(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), body.toString("base64")].join(".");
}

export function decrypt(stored: string): string {
  if (!stored) return "";
  const [v, iv, tag, body] = stored.split(".");
  if (v !== "v1") throw new Error("Unknown encryption format");
  const d = createDecipheriv("aes-256-gcm", secretKey(), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(body, "base64")), d.final()]).toString("utf8");
}

const SCRYPT = { N: 16384, r: 8, p: 1, len: 64 };
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, SCRYPT.len, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [alg, N, r, p, salt, hash] = stored.split("$");
  if (alg !== "scrypt") return false;
  const want = Buffer.from(hash, "base64");
  const got = scryptSync(password, Buffer.from(salt, "base64"), want.length, { N: +N, r: +r, p: +p });
  return want.length === got.length && timingSafeEqual(want, got);
}

/** A password every account must meet. Returns a message, or null when it is fine. */
export function passwordProblem(pw: string): string | null {
  if (pw.length < 10) return "Use at least 10 characters.";
  if (!/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw)) return "Use letters and at least one number.";
  if (pw.length > 200) return "Use at most 200 characters.";
  return null;
}

export const newToken = () => randomBytes(32).toString("base64url");
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
