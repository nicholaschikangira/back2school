"use client";
import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { analyse } from "@/lib/analytics";
import { insights, SHORT, type Kpi, type View } from "@/lib/insights";
import { download, flat, rollup } from "@/lib/export";
import type { Edit, Item, R, StockStatus } from "@/lib/types";

const NAV: [View, string][] = [["dashboard", "Dashboard"], ["actions", "Action queue"], ["overstock", "Overstock"], ["quality", "Data quality"],
  ["orders", "Orders"], ["shipping", "Shipping"], ["reports", "Reports"]];
const STATUSES = ["ORDER PLACED", "PFI SENT TO ACCOUNTS", "WIP", "SUFFICIENT", "SUBSTITUTE", "RECEIVED"];
const PILL: Record<StockStatus, string> = { STOCKOUT: "bg-bad/15 text-bad", CRITICAL: "bg-bad/15 text-bad", LOW: "bg-warn/15 text-warn",
  HEALTHY: "bg-brand/15 text-brand", OVERSTOCK: "bg-sky-400/15 text-sky-300", NO_DEMAND: "bg-slate-500/20 text-slate-300", NO_STOCK_DATA: "bg-slate-500/20 text-slate-300" };
const TONE = { bad: "border-bad/50", warn: "border-warn/50", info: "border-sky-400/40", good: "border-brand/50" };
const fmt = (n: number | null) => (n === null ? "—" : n.toLocaleString());
const inp = "rounded-md border border-line bg-bg px-2 py-1 text-sm text-white placeholder:text-muted";
const btn = "rounded-lg border border-brand px-3 py-1.5 text-sm text-brand hover:bg-brand/10 disabled:opacity-40";

export default function Planner({ initial }: { initial: Item[] }) {
  const [items, setItems] = useState(initial);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<View>("dashboard"); const [kpi, setKpi] = useState<Kpi>(null);
  const [q, setQ] = useState(""); const [cat, setCat] = useState("All");
  const [growthPct, setG] = useState(10); const [safetyPct, setS] = useState(15); const [cutoff, setCutoff] = useState("2027-01-10");
  const [sort, setSort] = useState<{ k: string; d: 1 | -1 }>({ k: "planned", d: -1 });
  const [page, setPage] = useState(0); const [size, setSize] = useState(50);
  const [sel, setSel] = useState<Set<string>>(new Set()); const [toast, setToast] = useState(""); const [err, setErr] = useState("");

  useEffect(() => { try { const s = JSON.parse(localStorage.getItem("btsp") ?? "{}");
    if (s.edits) setEdits(s.edits); if (s.g != null) setG(s.g); if (s.s != null) setS(s.s); if (s.cutoff) setCutoff(s.cutoff); } catch {} setLoaded(true); }, []);
  useEffect(() => { if (loaded) localStorage.setItem("btsp", JSON.stringify({ edits, g: growthPct, s: safetyPct, cutoff })); }, [edits, growthPct, safetyPct, cutoff, loaded]);
  const set = (sku: string, p: Partial<Edit>) => setEdits((x) => ({ ...x, [sku]: { ...x[sku], ...p } }));

  const rows: R[] = useMemo(() => analyse(items.map((i) => { const e = edits[i.sku] ?? {};
    return { ...i, orderStatus: e.status ?? i.orderStatus, orderQty: e.placedQty ?? i.orderQty, stock: i.stock === null ? null : i.stock + (e.received ?? 0) }; }),
    { growthPct, safetyPct }).map((r) => { const e = edits[r.sku] ?? {}; const done = /SUFFICIENT|SUBSTITUTE/.test(r.orderStatus);
    return { ...r, e, planned: done ? 0 : e.qty ?? r.suggested, issues: e.ack ? [] : r.issues }; }), [items, edits, growthPct, safetyPct]);
  const cats = useMemo(() => ["All", ...[...new Set(rows.map((r) => r.category))].sort()], [rows]);
  const tips = useMemo(() => insights(rows), [rows]);

  const open = (r: R) => SHORT.includes(r.status) && r.planned > 0 && (!/PLACED/i.test(r.orderStatus) || r.orderQty === 0);
  const test: Record<View, (r: R) => boolean> = {
    dashboard: (r) => kpi === "stockout" ? r.status === "STOCKOUT" : kpi === "short" ? r.status === "CRITICAL" || r.status === "LOW" : kpi === "overstock" ? r.status === "OVERSTOCK" : kpi === "issues" ? r.issues.length > 0 : true,
    actions: open, overstock: (r) => r.status === "OVERSTOCK", quality: (r) => r.issues.length > 0,
    orders: (r) => r.planned > 0 || /PFI|PLACED|WIP/i.test(r.orderStatus), shipping: (r) => /PLACED|WIP|PFI/i.test(r.orderStatus), reports: () => true };
  const base = rows.filter((r) => (cat === "All" || r.category === cat) && (!q || (r.sku + r.description).toLowerCase().includes(q.toLowerCase())) && test[view](r));
  const val = (r: R, k: string) => k === "sku" ? r.sku : k === "sales" ? r.sales : k === "stock" ? r.stock ?? -1 : k === "cover" ? r.cover ?? 1e9 : k === "planned" ? r.planned : r.status;
  const sorted = [...base].sort((a, b) => { const x = val(a, sort.k), y = val(b, sort.k); return (x < y ? -1 : x > y ? 1 : 0) * sort.d; });
  const pages = Math.max(1, Math.ceil(sorted.length / size)), shown = sorted.slice(page * size, page * size + size);

  const go = (v: View, k: Kpi = null) => { setView(v); setKpi(k); setPage(0); setSel(new Set()); setSort({ k: v === "overstock" ? "cover" : "planned", d: -1 }); };
  const approve = (r: R) => set(r.sku, { status: "ORDER PLACED", placedQty: r.planned, qty: undefined });
  const count = (f: (r: R) => boolean) => rows.filter(f).length;
  const kpis: { l: string; v: number; k: Kpi; bad?: boolean }[] = [{ l: "SKUs tracked", v: rows.length, k: null },
    { l: "Stockouts with demand", v: count((r) => r.status === "STOCKOUT"), k: "stockout", bad: true },
    { l: "Critical or low", v: count((r) => r.status === "CRITICAL" || r.status === "LOW"), k: "short", bad: true },
    { l: "Overstocked", v: count((r) => r.status === "OVERSTOCK"), k: "overstock" }, { l: "Data issues", v: count((r) => r.issues.length > 0), k: "issues" }];
  const badge: Partial<Record<View, number>> = { actions: count(open), quality: count((r) => r.issues.length > 0) };

  async function upload(f?: File) { if (!f) return; setErr("");
    const fd = new FormData(); fd.set("file", f); const res = await fetch("/api/upload", { method: "POST", body: fd }); const j = await res.json();
    if (!res.ok) return setErr(j.error); setItems(j.items); go("dashboard");
    const a = analyse(j.items, { growthPct, safetyPct });
    setToast(`Loaded ${a.length} SKUs in ${new Set(a.map((r) => r.category)).size} categories. ${a.filter((r) => r.status === "STOCKOUT").length} stockouts, ${a.filter((r) => r.issues.length).length} data issues. Your saved edits were kept.`); }

  const Th = ({ k, children, r }: { k: string; children: string; r?: boolean }) => (
    <th className={`px-3 py-3 font-medium ${r ? "text-right" : ""}`} aria-sort={sort.k === k ? (sort.d === 1 ? "ascending" : "descending") : "none"}>
      <button onClick={() => setSort({ k, d: sort.k === k ? (-sort.d as 1 | -1) : -1 })}>{children}{sort.k === k ? (sort.d === 1 ? " ▲" : " ▼") : ""}</button></th>);
  const supp = Object.entries(base.reduce<Record<string, [number, number]>>((m, r) => { const s = r.e.supplier || "Unassigned"; const c = m[s] ?? [0, 0]; m[s] = [c[0] + 1, c[1] + r.planned]; return m; }, {}));
  const act = (r: R) => view === "actions" || view === "orders" ? <button className={btn} disabled={!r.planned} onClick={() => approve(r)}>Approve</button>
    : view === "overstock" ? <span className="text-xs text-muted">{fmt(r.gap)} excess · {r.cover! > 5 ? "clear or bundle" : "pause reorders"}</span>
    : view === "quality" ? <div className="text-xs text-warn">{r.issues.join(" · ")}<br /><button className="mt-1 text-brand underline" onClick={() => set(r.sku, { ack: true })}>Acknowledge</button></div> : null;

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-side p-4 md:flex">
        <div className="mb-6 rounded-xl bg-white p-2"><Image src="/first-pack-logo.png" alt="First Pack" width={160} height={87} priority className="h-auto w-full" /></div>
        <nav className="flex flex-col gap-1" aria-label="Main">{NAV.map(([id, l]) => (
          <button key={id} onClick={() => go(id)} aria-current={view === id} className={`flex justify-between rounded-lg border-l-2 px-3 py-2 text-left text-sm ${view === id ? "border-brand bg-head text-white" : "border-transparent text-muted hover:text-white"}`}>
            {l}{badge[id] ? <span className="rounded-full bg-bad/20 px-2 text-xs text-bad">{badge[id]}</span> : null}</button>))}</nav>
        <p className="mt-auto text-xs text-muted">Edits save in this browser.</p>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-6">
        <header className="mb-5 flex flex-wrap items-center gap-3">
          <h1 className="mr-auto text-xl font-semibold">Back-To-School Inventory Planner</h1>
          <select aria-label="View" value={view} onChange={(e) => go(e.target.value as View)} className={`${inp} md:hidden`}>{NAV.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>
          <input aria-label="Search" placeholder="Search SKU or item" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className={`${inp} w-56 py-2`} />
          <label className={`${btn} cursor-pointer py-2`}>Upload report<input type="file" accept=".xlsx" hidden onChange={(e) => upload(e.target.files?.[0])} /></label>
        </header>
        {err && <p role="alert" className="mb-3 rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{err}</p>}
        {toast && <p role="status" className="mb-3 flex justify-between rounded-lg bg-brand/15 px-3 py-2 text-sm text-brand">{toast}<button onClick={() => setToast("")} aria-label="Dismiss">✕</button></p>}

        <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">{kpis.map((k) => (
          <button key={k.l} onClick={() => go("dashboard", kpi === k.k ? null : k.k)} aria-pressed={view === "dashboard" && kpi === k.k}
            className={`rounded-xl border bg-panel p-4 text-left hover:border-brand ${view === "dashboard" && kpi === k.k ? "border-brand" : "border-line"}`}>
            <div className={`text-2xl font-semibold ${k.bad && k.v ? "text-bad" : ""}`}>{k.v.toLocaleString()}</div><div className="text-xs text-muted">{k.l}</div></button>))}</section>

        {view === "dashboard" && !kpi && <section aria-label="Insights" className="mb-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{tips.map((t) => (
          <div key={t.title} className={`rounded-xl border bg-panel p-4 ${TONE[t.tone]}`}><h2 className="text-sm font-medium">{t.title}</h2><p className="mt-1 text-xs text-muted">{t.text}</p>
            {t.go && <button className="mt-2 text-xs text-brand underline" onClick={() => go(t.go!.view, t.go!.kpi ?? null)}>View items</button>}</div>))}</section>}

        {view === "reports" ? (
          <section className="space-y-3 rounded-xl border border-line bg-panel p-5 text-sm"><h2 className="font-medium">Export for Purchasing, Accounts and Warehouse</h2>
            <p className="text-muted">Exports use the category and search filters above. Excel files include a category rollup sheet.</p>
            {([["Full plan", () => rows, "full-plan"], ["Action queue", () => rows.filter(open), "action-queue"], ["Order plan", () => rows.filter(test.orders), "order-plan"],
               ["Overstock", () => rows.filter(test.overstock), "overstock"], ["Data issues", () => rows.filter(test.quality), "data-issues"]] as [string, () => R[], string][]).map(([l, f, n]) => {
              const d = f().filter((r) => cat === "All" || r.category === cat);
              return <div key={n} className="flex items-center gap-3"><span className="w-32">{l} ({d.length})</span>
                <button className={btn} onClick={() => download(n, { [l]: d.map(flat), Rollup: rollup(d) }, "xlsx")}>Excel</button>
                <button className={btn} onClick={() => download(n, { [l]: d.map(flat) }, "csv")}>CSV</button></div>; })}
            <p className="text-xs text-muted">For PDF, use your browser’s Print and choose Save as PDF.</p></section>
        ) : (<>
          <section className="mb-3 flex flex-wrap items-center gap-3 text-sm">
            <select aria-label="Category" value={cat} onChange={(e) => { setCat(e.target.value); setPage(0); }} className={`${inp} py-2`}>{cats.map((c) => <option key={c}>{c}</option>)}</select>
            <label className="flex items-center gap-2 text-muted">Growth %<input type="number" value={growthPct} onChange={(e) => setG(+e.target.value)} className={`${inp} w-16`} /></label>
            <label className="flex items-center gap-2 text-muted">Safety stock %<input type="number" value={safetyPct} onChange={(e) => setS(+e.target.value)} className={`${inp} w-16`} /></label>
            {view === "shipping" && <label className="flex items-center gap-2 text-muted">Cutoff<input type="date" value={cutoff} onChange={(e) => setCutoff(e.target.value)} className={inp} /></label>}
            {kpi && <button className={btn} onClick={() => setKpi(null)}>Filter: {kpis.find((k) => k.k === kpi)?.l} ✕</button>}
            {sel.size > 0 && <><button className={btn} onClick={() => { shown.filter((r) => sel.has(r.sku) && r.planned > 0).forEach(approve); setSel(new Set()); }}>Approve {sel.size}</button>
              <button className={btn} onClick={() => download("selected", { Selected: rows.filter((r) => sel.has(r.sku)).map(flat) }, "xlsx")}>Export {sel.size}</button></>}
            <span className="ml-auto text-muted">{sorted.length.toLocaleString()} items</span></section>
          <details className="mb-3 text-xs text-muted"><summary className="cursor-pointer text-brand">How suggested orders are calculated</summary>
            <p className="mt-2 max-w-3xl">Suggested = Nov–Feb sales × (1 + Growth %) × (1 + Safety %) − stock − quantity already ordered. Cover = stock ÷ sales. Out of stock: 0 stock. Critical: under 25%. Low: 25–75%. Healthy: 75–200%. Overstock: over 200%. An item can be healthy and still need an order when its stock is below the grown target. Items marked ORDER PLACED with quantity 0 are not counted as ordered, so enter the placed quantity. SUFFICIENT and SUBSTITUTE set the planned order to 0. Typing in Planned order overrides the suggestion.</p></details>
          {view === "orders" && <div className="mb-3 flex flex-wrap gap-2 text-xs">{supp.map(([s, [k, u]]) => <span key={s} className="rounded-lg border border-line bg-panel px-3 py-1.5">{s}: {k} SKUs, {fmt(u)} units</span>)}</div>}
          <datalist id="suppliers">{["MERPAK", "MAXLEAF", "DELI"].map((s) => <option key={s} value={s} />)}</datalist>
          {items.length === 0 ? <p className="rounded-xl border border-dashed border-line p-10 text-center text-muted">Upload your Back To School report (.xlsx) to start planning.</p>
          : shown.length === 0 ? <p className="rounded-xl border border-dashed border-line p-10 text-center text-muted">Nothing here. Clear the filters or pick another view.</p>
          : <div className="overflow-x-auto rounded-xl border border-line bg-panel"><table className="w-full min-w-[1000px] text-sm">
            <thead className="bg-head text-left text-xs text-slate-200"><tr>
              <th className="px-3"><input type="checkbox" aria-label="Select page" checked={shown.every((r) => sel.has(r.sku))} onChange={(e) => setSel(new Set(e.target.checked ? shown.map((r) => r.sku) : []))} /></th>
              <Th k="sku">SKU</Th><th className="px-3">Title</th><th className="px-3">Category</th><Th k="sales" r>Nov–Feb sales</Th><Th k="stock" r>{view === "shipping" ? "Stock (incl. received)" : "Stock"}</Th><Th k="cover" r>Cover</Th>
              {view === "shipping" ? <><th className="px-3 text-right">On order</th><th className="px-3">ETA</th><th className="px-3">Arrival</th><th className="px-3">Receive</th></>
              : <><Th k="planned" r>Planned order</Th><th className="px-3">Order status</th><th className="px-3">Supplier and note</th><Th k="status">Health</Th><th className="px-3">Action</th></>}</tr></thead>
            <tbody>{shown.map((r) => { const late = r.e.eta ? r.e.eta > cutoff : null; return (
              <tr key={r.sku} className="border-t border-line align-top hover:bg-head/30">
                <td className="px-3 py-2.5"><input type="checkbox" aria-label={`Select ${r.sku}`} checked={sel.has(r.sku)} onChange={() => setSel((s) => { const n = new Set(s); n.has(r.sku) ? n.delete(r.sku) : n.add(r.sku); return n; })} /></td>
                <td className="px-3 py-2.5 text-muted">{r.sku}</td>
                <td className="px-3 py-2.5 text-brand">{r.description}{r.substitute && <span className="ml-2 text-xs text-muted">use {r.substitute}</span>}</td>
                <td className="px-3 py-2.5 text-muted">{r.category}</td>
                <td className="px-3 py-2.5 text-right">{fmt(r.sales)}</td><td className="px-3 py-2.5 text-right">{fmt(r.stock)}</td>
                <td className="px-3 py-2.5 text-right">{r.cover === null ? "—" : `${Math.round(r.cover * 100)}%`}</td>
                {view === "shipping" ? <>
                  <td className="px-3 py-2.5 text-right">{fmt(r.orderQty)}</td>
                  <td className="px-3 py-2.5"><input type="date" aria-label={`ETA ${r.sku}`} value={r.e.eta ?? ""} onChange={(e) => set(r.sku, { eta: e.target.value })} className={inp} /></td>
                  <td className="px-3 py-2.5 text-xs">{late === null ? <span className="text-muted">No ETA</span> : late ? <span className="text-bad">After cutoff</span> : <span className="text-brand">On time</span>}</td>
                  <td className="px-3 py-2.5"><button className={btn} disabled={!r.orderQty} onClick={() => set(r.sku, { received: (r.e.received ?? 0) + r.orderQty, placedQty: 0, status: "RECEIVED" })}>Receive all</button></td></> : <>
                  <td className="px-3 py-2.5 text-right"><input type="number" min={0} aria-label={`Planned order ${r.sku}`} title={`Suggested ${fmt(r.suggested)}`} value={r.e.qty ?? r.planned}
                    onChange={(e) => set(r.sku, { qty: e.target.value === "" ? undefined : +e.target.value })} className={`${inp} w-28 text-right ${r.e.qty !== undefined ? "border-brand" : ""}`} /></td>
                  <td className="px-3 py-2.5"><select aria-label={`Status ${r.sku}`} value={r.orderStatus} onChange={(e) => set(r.sku, { status: e.target.value })} className={inp}>
                    {[...new Set(["", r.orderStatus, ...STATUSES])].map((s) => <option key={s} value={s}>{s || "—"}</option>)}</select></td>
                  <td className="px-3 py-2.5"><input list="suppliers" placeholder="Supplier" aria-label={`Supplier ${r.sku}`} value={r.e.supplier ?? ""} onChange={(e) => set(r.sku, { supplier: e.target.value })} className={`${inp} mb-1 w-32`} />
                    <input placeholder="Note" aria-label={`Note ${r.sku}`} value={r.e.note ?? ""} onChange={(e) => set(r.sku, { note: e.target.value })} className={`${inp} w-32`} /></td>
                  <td className="px-3 py-2.5"><span className={`rounded-full px-2.5 py-1 text-xs ${PILL[r.status]}`}>{r.status.replace(/_/g, " ").toLowerCase()}</span></td>
                  <td className="px-3 py-2.5">{act(r)}</td></>}
              </tr>); })}</tbody></table>
            <div className="flex items-center gap-3 border-t border-line p-3 text-xs text-muted">
              <button className={btn} disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>Page {page + 1} of {pages}
              <button className={btn} disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button>
              <label className="ml-auto">Rows <select value={size} onChange={(e) => { setSize(+e.target.value); setPage(0); }} className={inp}>{[25, 50, 100, 250].map((n) => <option key={n}>{n}</option>)}</select></label></div></div>}
        </>)}
      </main>
    </div>);
}
