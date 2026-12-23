import type { R, StockStatus } from "./types";
export type View = "dashboard" | "actions" | "overstock" | "quality" | "orders" | "shipping" | "reports";
export type Kpi = "stockout" | "short" | "overstock" | "issues" | null;
export interface Insight { tone: "bad" | "warn" | "info" | "good"; title: string; text: string; go?: { view: View; kpi?: Kpi } }
export const SHORT: StockStatus[] = ["STOCKOUT", "CRITICAL", "LOW"];
const n = (x: number) => Math.round(x).toLocaleString();

export function insights(rows: R[]): Insight[] {
  const out: Insight[] = [];
  const so = rows.filter((r) => r.status === "STOCKOUT").sort((a, b) => b.sales - a.sales);
  if (so.length) out.push({ tone: "bad", title: `${so.length} SKUs are out of stock but still selling`,
    text: `Largest: ${so.slice(0, 3).map((r) => `${r.sku} (${n(r.sales)} sold)`).join(", ")}. Order these first.`, go: { view: "dashboard", kpi: "stockout" } });
  const open = rows.filter((r) => SHORT.includes(r.status) && r.planned > 0 && (!/PLACED/i.test(r.orderStatus) || r.orderQty === 0));
  if (open.length) out.push({ tone: "bad", title: `${open.length} short SKUs have no confirmed order`,
    text: `${n(open.reduce((a, r) => a + r.planned, 0))} units still to order. Approve them from the Action queue.`, go: { view: "actions" } });
  const ghost = rows.filter((r) => /ORDER PLACED/i.test(r.orderStatus) && r.orderQty === 0 && r.planned > 0);
  if (ghost.length) out.push({ tone: "warn", title: `${ghost.length} items say ORDER PLACED with quantity 0`,
    text: "The sheet shows an order but not how much. Enter the placed quantity so suggested orders stop double counting.", go: { view: "quality" } });
  const top = [...rows].sort((a, b) => b.sales - a.sales).slice(0, 10), tot = rows.reduce((a, r) => a + r.sales, 0) || 1;
  const topBad = top.filter((r) => SHORT.includes(r.status)).length;
  out.push({ tone: topBad ? "warn" : "good", title: `Top 10 SKUs drive ${Math.round((top.reduce((a, r) => a + r.sales, 0) / tot) * 100)}% of units`,
    text: topBad ? `${topBad} of them are low or out of stock. Protect these first.` : "All of them are currently covered." });
  const ov = rows.filter((r) => r.status === "OVERSTOCK");
  if (ov.length) { const by: Record<string, number> = {};
    ov.forEach((r) => (by[r.category] = (by[r.category] ?? 0) + r.gap));
    const [c, u] = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    out.push({ tone: "info", title: `${n(ov.reduce((a, r) => a + r.gap, 0))} excess units across ${ov.length} SKUs`,
      text: `${c} holds the most (${n(u)}). Pause reorders and consider bundles or clearance.`, go: { view: "overstock" } }); }
  const cats = [...new Set(rows.map((r) => r.category))].map((c) => { const g = rows.filter((r) => r.category === c);
    return { c, k: g.length, p: g.filter((r) => SHORT.includes(r.status)).length / g.length }; }).filter((x) => x.k >= 5).sort((a, b) => b.p - a.p)[0];
  if (cats && cats.p > 0.1) out.push({ tone: "warn", title: `${cats.c} is the most exposed category`, text: `${Math.round(cats.p * 100)}% of its ${cats.k} SKUs are low or out of stock.` });
  const bad = rows.filter((r) => r.issues.length).length;
  if (bad) out.push({ tone: "info", title: `${bad} items have data issues`, text: "Fix or acknowledge them so planning numbers can be trusted.", go: { view: "quality" } });
  return out;
}

/** Free, rule-based insights from what moved since the last upload and what the team changed. No API key needed. */
export function movementTips(m: import("./types").Movement | null, log: import("./types").Activity[]): Insight[] {
  const out: Insight[] = [];
  if (!m) out.push({ tone: "info", title: "No upload movement yet", text: "Upload a newer stock report and this panel will show what was received, what ran out and what recovered." });
  else {
    out.push({ tone: m.restocked ? "good" : "info", title: `${m.restocked} SKUs received stock since the last upload`,
      text: `${n(m.unitsIn)} units came in and ${n(m.unitsOut)} units went out. ${m.restocked ? "Check that received items now show the right order status." : "Chase open orders if you expected deliveries."}` });
    if (m.newlyOutCount) out.push({ tone: "bad", title: `${m.newlyOutCount} SKUs ran out since the last upload`, text: `Including ${m.newlyOut.slice(0, 5).join(", ")}. Place or chase orders for these first.` });
    if (m.recoveredCount) out.push({ tone: "good", title: `${m.recoveredCount} short SKUs recovered`, text: "They moved from low, critical or out of stock back to a safe level. You can mark their orders as received." });
    if (m.salesDelta) out.push({ tone: "info", title: `Sales window changed by ${m.salesDelta > 0 ? "+" : ""}${n(m.salesDelta)} units`, text: m.salesDelta > 0 ? "Demand is higher than before, so re-check suggested orders." : "Demand is lower than before, so some orders may now be too large." });
    if (m.added || m.removed) out.push({ tone: "warn", title: `${m.added} new and ${m.removed} missing SKUs`, text: "The item list changed between uploads. Check that nothing was dropped by mistake." });
  }
  if (log.length) { const last = log.filter((l) => l.sku !== "—").slice(0, 3);
    out.push({ tone: "info", title: `${log.length} team changes logged`, text: last.length ? `Latest: ${last.map((l) => `${l.sku} ${l.text.toLowerCase()}`).join("; ")}.` : "Only uploads so far." }); }
  return out;
}
