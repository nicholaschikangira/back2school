import * as XLSX from "xlsx";
import type { Item } from "./types";

const CATEGORY: Record<string, string> = { OST: "Other Stationery", BKS: "Books", PEN: "Pens & Pencils",
  PAP: "Paper", FIL: "Files", TOY: "Toys", MRK: "Markers", ENV: "Envelopes" };
const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : null);

/** Reads the "Report" sheet. Stock/variance are cached formula values, so they must be present in the file. */
export function parseWorkbook(buf: Buffer | ArrayBuffer): Item[] {
  const wb = XLSX.read(buf, { type: "buffer" });
  const ws = wb.Sheets["Report"] ?? wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: null });
  const start = rows.findIndex((r) => r[0] === "Item Number");
  if (start < 0) throw new Error('Header row "Item Number" not found');
  const seen = new Set<string>(), out: Item[] = [];
  for (const r of rows.slice(start + 1)) {
    const sku = String(r[0] ?? "").trim();
    if (!sku || sku === "Item Number" || seen.has(sku)) continue;
    seen.add(sku);
    const q = r[5];
    out.push({ sku, description: String(r[1] ?? "").trim(),
      category: CATEGORY[sku.slice(0, 3)] ?? "Other",
      sales: num(r[2]) ?? 0, stock: num(r[3]),
      orderQty: num(q) ?? 0, substitute: typeof q === "string" ? q : undefined,
      orderStatus: String(r[6] ?? "").trim() });
  }
  return out;
}
