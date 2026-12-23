export type StockStatus = "STOCKOUT" | "CRITICAL" | "LOW" | "HEALTHY" | "OVERSTOCK" | "NO_DEMAND" | "NO_STOCK_DATA";
export interface Item {
  sku: string; description: string; category: string;
  sales: number; stock: number | null; orderQty: number; orderStatus: string; substitute?: string;
}
export interface Row extends Item { status: StockStatus; cover: number | null; gap: number; suggested: number; issues: string[]; }
export interface Edit { qty?: number; placedQty?: number; received?: number; status?: string; supplier?: string; note?: string; eta?: string; ack?: boolean; }
export interface R extends Row { e: Edit; planned: number; }
export interface Movement { at: string; skus: number; added: number; removed: number; restocked: number; unitsIn: number; unitsOut: number; salesDelta: number; newlyOutCount: number; newlyOut: string[]; recoveredCount: number; }
export interface Activity { t: string; sku: string; text: string; }
export interface AiInsight { tone: "bad" | "warn" | "info" | "good"; title: string; text: string; }
