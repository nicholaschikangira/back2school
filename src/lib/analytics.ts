import type { Item, Row, StockStatus } from "./types";
export interface Settings { growthPct: number; safetyPct: number; }

export function classify(sales: number, stock: number | null): StockStatus {
  if (stock === null) return "NO_STOCK_DATA";
  if (sales <= 0) return "NO_DEMAND";
  if (stock <= 0) return "STOCKOUT";
  const cover = stock / sales;
  if (cover < 0.25) return "CRITICAL";
  if (cover < 0.75) return "LOW";
  if (cover > 2) return "OVERSTOCK";
  return "HEALTHY";
}

/** Units still to order after stock and already-ordered quantity. */
export function suggestedOrder(i: Item, s: Settings): number {
  const target = i.sales * (1 + s.growthPct / 100) * (1 + s.safetyPct / 100);
  return Math.max(0, Math.round(target - (i.stock ?? 0) - i.orderQty));
}

export function analyse(items: Item[], s: Settings): Row[] {
  return items.map((i) => {
    const status = classify(i.sales, i.stock);
    const gap = (i.stock ?? 0) - i.sales;
    const issues: string[] = [];
    if (i.category === "Other") issues.push("Unmapped category");
    if (i.stock === null) issues.push("No stock match");
    if (gap < 0 && i.orderQty === 0 && !i.orderStatus) issues.push("Short, no decision");
    if (i.orderQty > 0 && !i.orderStatus) issues.push("Quantity, no status");
    if (/ORDER PLACED/i.test(i.orderStatus) && i.orderQty === 0) issues.push("Placed, quantity 0");
    return { ...i, status, gap, cover: i.stock !== null && i.sales > 0 ? i.stock / i.sales : null,
      suggested: status === "NO_DEMAND" || status === "NO_STOCK_DATA" ? 0 : suggestedOrder(i, s), issues };
  });
}
