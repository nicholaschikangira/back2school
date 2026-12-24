import ExcelJS from "exceljs";
import fs from "node:fs";
import path from "node:path";
export const runtime = "nodejs";

interface In { sku: string; stock: number | null; qty: number; status: string }
// Minimal shapes for the parts of exceljs we use, so the build does not depend on its type definitions.
interface Cell { value: unknown }
interface Sheet { rowCount: number; getCell(row: number, col: number): Cell }
interface Book {
  xlsx: { load(data: Buffer): Promise<unknown>; writeBuffer(): Promise<ArrayBuffer> };
  eachSheet(cb: (ws: Sheet) => void): void;
  calcProperties?: { fullCalcOnLoad?: boolean };
}

/** Fills the original workbook in place: same sheets, styles, totals and layout. Only stock, action qty and action status cells change. */
export async function POST(req: Request) {
  const fd = await req.formData();
  const m = new Map((JSON.parse(String(fd.get("rows") ?? "[]")) as In[]).map((r) => [r.sku, r]));
  const t = fd.get("template");
  const fallback = path.join(process.cwd(), "data", "BackToSchool_Report.xlsx");
  if (!(t instanceof File) && !fs.existsSync(fallback))
    return new Response("Upload a report first. It is used as the template for the download.", { status: 400 });
  const buf = t instanceof File ? Buffer.from(await t.arrayBuffer()) : fs.readFileSync(fallback);

  const wb = new ExcelJS.Workbook() as unknown as Book;
  await wb.xlsx.load(buf);
  wb.eachSheet((ws) => {
    let h = 0;
    for (let r = 1; r <= 3; r++) if (ws.getCell(r, 1).value === "Item Number") { h = r; break; }
    if (!h) return;
    const hasG = !!ws.getCell(h, 7).value;
    for (let r = h + 1; r <= ws.rowCount; r++) {
      const d = m.get(String(ws.getCell(r, 1).value ?? "").trim());
      if (!d) continue;
      if (d.stock !== null) ws.getCell(r, 4).value = d.stock;
      const f = ws.getCell(r, 6);
      if (typeof f.value !== "string") f.value = d.qty;
      if (hasG) ws.getCell(r, 7).value = d.status || null;
      else if (typeof f.value === "string" && d.status) f.value = d.status;
    }
  });
  wb.calcProperties = { ...(wb.calcProperties ?? {}), fullCalcOnLoad: true };
  const out = await wb.xlsx.writeBuffer();
  return new Response(new Uint8Array(out), { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": 'attachment; filename="BackToSchool_Report.xlsx"' } });
}
