import * as XLSX from "xlsx";
import type { R } from "./types";
export const flat = (r: R) => ({ SKU: r.sku, Title: r.description, Category: r.category, Sales: r.sales, Stock: r.stock ?? "",
  "Cover %": r.cover === null ? "" : Math.round(r.cover * 100), Health: r.status, "Planned order": r.planned, "Order status": r.orderStatus,
  Supplier: r.e.supplier ?? "", Note: r.e.note ?? "", ETA: r.e.eta ?? "", Issues: r.issues.join("; ") });
export function rollup(rows: R[]) {
  const m = new Map<string, Record<string, string | number>>();
  for (const r of rows) { const o = m.get(r.category) ?? { Category: r.category, SKUs: 0, Sales: 0, Stock: 0, "Short SKUs": 0, Overstock: 0, "Units to order": 0 };
    o.SKUs = +o.SKUs + 1; o.Sales = +o.Sales + r.sales; o.Stock = +o.Stock + (r.stock ?? 0);
    if (["STOCKOUT", "CRITICAL", "LOW"].includes(r.status)) o["Short SKUs"] = +o["Short SKUs"] + 1;
    if (r.status === "OVERSTOCK") o.Overstock = +o.Overstock + 1; o["Units to order"] = +o["Units to order"] + r.planned; m.set(r.category, o); }
  return [...m.values()];
}
export function download(name: string, sheets: Record<string, object[]>, fmt: "xlsx" | "csv") {
  const wb = XLSX.utils.book_new(), [first] = Object.entries(sheets);
  for (const [k, d] of fmt === "csv" ? [first] : Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(d), k.slice(0, 31));
  XLSX.writeFile(wb, `${name}.${fmt}`, fmt === "csv" ? { bookType: "csv" } : undefined);
}
