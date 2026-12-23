import { currentUser } from "@/lib/auth";
import { buildReport, type ReportKind } from "@/lib/report";
import { reportPdf } from "@/lib/pdf";
import { audit } from "@/lib/audit";
import { clientLabel } from "@/lib/config";

// GET /api/report?client=12&kind=company&period=2026-12  → PDF download
export async function GET(req: Request) {
  const me = await currentUser();
  if (!me) return new Response("Sign in first.", { status: 401 });
  const q = new URL(req.url).searchParams;
  const r = await buildReport(Number(q.get("client")), q.get("kind") as ReportKind, q.get("period") || "", me);
  if (!r) return new Response("Report not found.", { status: 404 });
  const pdf = reportPdf(r);
  await audit(me.id, `downloaded ${r.title.toLowerCase()}`, clientLabel({ name: r.client, store: r.store }), r.period);
  const name = `${r.store || r.client} - ${r.title} - ${r.period}.pdf`.replace(/[\\/:*?"<>|]+/g, "-");
  return new Response(pdf as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name.replace(/[^\x20-\x7E]/g, "")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "no-store",
    },
  });
}
