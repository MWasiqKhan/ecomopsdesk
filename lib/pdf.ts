// Draws a Report as an A4 PDF on the server.
import { readFileSync } from "node:fs";
import path from "node:path";
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { BRANDS, clientLabel } from "./config";
import type { Report } from "./report";

// The built-in PDF fonts only cover Latin-1 plus a few typographic marks.
const clean = (v: string) => String(v ?? "").replace(/•/g, "*").replace(/[−–]/g, "-").replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF—‘’“”…]/g, "");

/** The brand logo as a data URL plus its width/height ratio (read from the PNG header). */
function logoData(brand: string): { url: string; ratio: number } | null {
  const b = BRANDS.find((x) => x.id === brand);
  if (!b?.logo) return null;
  try {
    const buf = readFileSync(path.join(process.cwd(), "public", b.logo));
    return { url: "data:image/png;base64," + buf.toString("base64"), ratio: buf.readUInt32BE(16) / buf.readUInt32BE(20) };
  } catch { return null; }
}

export function reportPdf(r: Report): Uint8Array {
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: r.kind === "company" ? "landscape" : "portrait" });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 40;
  const INK: [number, number, number] = [17, 26, 46], MUTE: [number, number, number] = [110, 120, 142], BLUE: [number, number, number] = [36, 83, 255], SOFT: [number, number, number] = [244, 246, 250];
  let y = M;
  const logo = logoData(r.brand);
  if (logo) doc.addImage(logo.url, "PNG", M, y, Math.min(190, 30 * logo.ratio), Math.min(190, 30 * logo.ratio) / logo.ratio);
  else { doc.setFont("helvetica", "bold"); doc.setFontSize(20); doc.setTextColor(...INK); doc.text("Ecom", M, y + 22); doc.setTextColor(233, 130, 12); doc.text("Digitz", M + doc.getTextWidth("Ecom"), y + 22); }
  doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.setTextColor(...INK); doc.text(r.title, W - M, y + 12, { align: "right" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...MUTE);
  doc.text(clean(`Period: ${r.period}`), W - M, y + 26, { align: "right" });
  doc.text(clean(`Generated ${r.made} by ${r.by}`), W - M, y + 38, { align: "right" });
  doc.text(clean(`${clientLabel({ name: r.client, store: r.store })} · ${r.platform}`), M, y + 46);
  y += 56; doc.setDrawColor(...BLUE); doc.setLineWidth(2.5); doc.line(M, y, W - M, y); y += 22;
  const last = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  for (const s of r.sections) {
    if (y > H - 100) { doc.addPage(); y = M; }
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...BLUE); doc.text(s.title.toUpperCase(), M, y); y += 6;
    if ("kv" in s) {
      const rows: string[][] = [];
      for (let i = 0; i < s.kv.length; i += 2) rows.push([s.kv[i][0], s.kv[i][1], s.kv[i + 1]?.[0] ?? "", s.kv[i + 1]?.[1] ?? ""].map(clean));
      autoTable(doc, { startY: y, body: rows, theme: "plain", margin: { left: M, right: M }, styles: { fontSize: 9, cellPadding: 4, textColor: INK, lineColor: [226, 230, 238], lineWidth: { bottom: 0.6 } },
        columnStyles: { 0: { textColor: MUTE, cellWidth: 130 }, 1: { fontStyle: "bold" }, 2: { textColor: MUTE, cellWidth: 130 }, 3: { fontStyle: "bold" } } });
    } else if ("stats" in s) {
      autoTable(doc, { startY: y, head: [s.stats.map((x) => clean(x[0]))], body: [s.stats.map((x) => clean(x[1]))], theme: "plain", margin: { left: M, right: M },
        headStyles: { fontSize: 8, textColor: MUTE, fillColor: SOFT }, bodyStyles: { fontSize: 13, textColor: INK, fillColor: SOFT, font: "courier" }, styles: { cellPadding: { top: 6, bottom: 6, left: 8, right: 8 } } });
    } else {
      const t = s.table;
      if (!t.rows.length) { doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...MUTE); doc.text("Nothing recorded in this period.", M, y + 12); y += 34; continue; }
      const cs: Record<number, { halign: "right" }> = {};
      (t.num || []).forEach((i) => (cs[i] = { halign: "right" }));
      autoTable(doc, { startY: y, head: [t.head.map(clean)], body: t.rows.map((row) => row.map(clean)), foot: t.foot ? [t.foot.map(clean)] : undefined, showFoot: "lastPage", theme: "striped", margin: { left: M, right: M },
        styles: { fontSize: 8.5, cellPadding: 5, textColor: INK, overflow: "linebreak" }, headStyles: { fillColor: INK, textColor: 255, fontSize: 8 },
        footStyles: { fillColor: [228, 233, 245], textColor: INK, fontStyle: "bold" }, alternateRowStyles: { fillColor: SOFT }, columnStyles: cs });
    }
    y = last() + 24;
  }
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...MUTE);
    doc.text(clean(r.footer), M, H - 22);
    doc.text(`Page ${i} of ${n}`, W - M, H - 22, { align: "right" });
  }
  return new Uint8Array(doc.output("arraybuffer"));
}
