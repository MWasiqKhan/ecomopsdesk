"use server";

import { currentUser } from "@/lib/auth";
import { buildReport, type Report, type ReportKind } from "@/lib/report";

export async function getReport(clientId: number, kind: ReportKind, period: string): Promise<{ ok: true; report: Report } | { ok: false; error: string }> {
  const me = await currentUser();
  if (!me) return { ok: false, error: "Sign in again." };
  const r = await buildReport(clientId, kind, period, me);
  return r ? { ok: true, report: r } : { ok: false, error: "This report could not be made. The client may have been deleted." };
}
