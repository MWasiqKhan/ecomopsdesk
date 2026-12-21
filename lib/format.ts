// Formatting shared by server and browser code. Dates are plain YYYY-MM-DD strings
// in the office time zone (OPS_TZ, default Asia/Karachi). Money is stored as cents.

export const TZ = process.env.NEXT_PUBLIC_OPS_TZ || "Asia/Karachi";

export function todayStr(tz = TZ): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
const parts = (s: string) => s.split("-").map(Number);
export const parseDate = (s: string) => { const [y, m, d] = parts(s); return new Date(Date.UTC(y, m - 1, d || 1, 12)); };
export const ymd = (d: Date) => d.toISOString().slice(0, 10);
export function addDays(s: string, n: number) { const d = parseDate(s); d.setUTCDate(d.getUTCDate() + n); return ymd(d); }
export function addMonths(m: string, n: number) { const d = parseDate(m + "-01"); d.setUTCMonth(d.getUTCMonth() + n); return ymd(d).slice(0, 7); }
export function daysInMonth(m: string) { const [y, mo] = parts(m); return new Date(Date.UTC(y, mo, 0)).getUTCDate(); }
export const isMonth = (s: unknown): s is string => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s) && ymd(parseDate(s)) === s;

const fmt = (s: string, o: Intl.DateTimeFormatOptions) => parseDate(s).toLocaleDateString("en-US", { timeZone: "UTC", ...o });
export const fmtDate = (s?: string | null) => (s ? fmt(s, { month: "short", day: "numeric", year: "numeric" }) : "—");
export const fmtDay = (s: string) => fmt(s, { weekday: "long", month: "long", day: "numeric" });
export const fmtWeekday = (s: string) => fmt(s, { weekday: "short" });
export const monthName = (m: string) => fmt(m + "-01", { month: "long", year: "numeric" });
export const fmtStamp = (iso?: string | null) => iso ? new Date(iso).toLocaleString("en-US", { timeZone: TZ, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "—";

export const money = (cents: number | null | undefined) => {
  const v = (Number(cents) || 0) / 100;
  return (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
/** "12.50" or "12" from a form → 1250 cents. Returns null when it is not a valid amount. */
export function toCents(v: FormDataEntryValue | null | undefined): number | null {
  const s = String(v ?? "").trim().replace(/[$,\s]/g, "");
  if (s === "") return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(parseFloat(s) * 100);
}
export const centsToInput = (c: number | null | undefined) => (c ? (c / 100).toFixed(2) : "");

export function daysBetween(a: string, b: string) { return Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 864e5); }
