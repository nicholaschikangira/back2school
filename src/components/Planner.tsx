"use client";
import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { analyse } from "@/lib/analytics";
import { insights, movementTips } from "@/lib/insights";
import { supabase as db } from "@/lib/supabase";
import type { Activity, AiInsight, Edit, Item, Movement, R, Row, StockStatus } from "@/lib/types";

type View = "dashboard" | "actions" | "overstock" | "quality";
type Kpi = "stockout" | "short" | "overstock" | "issues" | null;
const NAV: { id: View; label: string }[] = [
  { id: "dashboard", label: "Dashboard" }, { id: "actions", label: "Action queue" },
  { id: "overstock", label: "Overstock" }, { id: "quality", label: "Data quality" } ];
const PILL: Record<StockStatus, string> = {
  STOCKOUT: "bg-bad/15 text-bad", CRITICAL: "bg-bad/15 text-bad", LOW: "bg-warn/15 text-warn",
  HEALTHY: "bg-brand/15 text-brand", OVERSTOCK: "bg-sky-400/15 text-sky-300",
  NO_DEMAND: "bg-slate-500/20 text-slate-300", NO_STOCK_DATA: "bg-slate-500/20 text-slate-300" };
const STATUSES = ["ORDER PLACED", "PFI SENT TO ACCOUNTS", "WIP", "SUFFICIENT", "SUBSTITUTE"];
const TONE = { bad: "border-bad/50", warn: "border-warn/50", info: "border-sky-400/40", good: "border-brand/50" };
const inp = "rounded-md border border-line bg-bg px-2 py-1 text-sm text-white";
const th = "sticky top-0 z-10 bg-head px-2 py-3 font-medium first:rounded-tl-xl last:rounded-tr-xl";
const SHORTS: StockStatus[] = ["STOCKOUT", "CRITICAL", "LOW"];
const fmt = (n: number | null) => (n === null ? "—" : n.toLocaleString());

function diff(oldI: Item[], newI: Item[], st: { growthPct: number; safetyPct: number }): Movement {
  const A = new Map(analyse(oldI, st).map((r) => [r.sku, r])), B = analyse(newI, st), seen = new Set(B.map((r) => r.sku));
  let added = 0, restocked = 0, unitsIn = 0, unitsOut = 0, salesDelta = 0, recovered = 0; const out: string[] = [];
  for (const r of B) { const o = A.get(r.sku); if (!o) { added++; continue; } const d = (r.stock ?? 0) - (o.stock ?? 0);
    if (d > 0) { restocked++; unitsIn += d; } else unitsOut -= d; salesDelta += r.sales - o.sales;
    if (o.status !== "STOCKOUT" && r.status === "STOCKOUT") out.push(r.sku); if (SHORTS.includes(o.status) && !SHORTS.includes(r.status)) recovered++; }
  return { at: new Date().toISOString(), skus: B.length, added, removed: [...A.keys()].filter((k) => !seen.has(k)).length, restocked, unitsIn, unitsOut, salesDelta, newlyOutCount: out.length, newlyOut: out.slice(0, 15), recoveredCount: recovered };
}

interface EditRow { sku: string; qty: number | null; status: string | null }
interface ActRow { created_at: string; user_email: string; sku: string; text: string }
const fail = (set: (m: string) => void) => ({ error }: { error: { message: string } | null }) => { if (error) set(`Could not save: ${error.message}`); };

export default function Planner({ initial, email = null }: { initial: Item[]; email?: string | null }) {
  const [items, setItems] = useState(initial);
  const [view, setView] = useState<View>("dashboard");
  const [kpi, setKpi] = useState<Kpi>(null);
  const [q, setQ] = useState(""); const [cat, setCat] = useState("All");
  const [growthPct, setG] = useState(10); const [safetyPct, setS] = useState(15);
  const [err, setErr] = useState(""); const [limit, setLimit] = useState(40);
  const [edits, setEdits] = useState<Record<string, Edit>>({}); const [log, setLog] = useState<Activity[]>([]);
  const [move, setMove] = useState<Movement | null>(null); const [file, setFile] = useState<File | null>(null); const [ready, setReady] = useState(false);
  const [ai, setAi] = useState<{ open: boolean; busy: boolean; list: AiInsight[]; err: string }>({ open: false, busy: false, list: [], err: "" });
  useEffect(() => { try { const x = JSON.parse(localStorage.getItem("btsp2") ?? "{}"); if (x.edits) setEdits(x.edits); if (x.log) setLog(x.log); if (x.move) setMove(x.move);
    if (x.g != null) setG(x.g); if (x.s != null) setS(x.s); } catch {} setReady(true); }, []);
  useEffect(() => { if (ready) localStorage.setItem("btsp2", JSON.stringify({ edits, log, move, g: growthPct, s: safetyPct })); }, [edits, log, move, growthPct, safetyPct, ready]);
  const note = (sku: string, text: string) => {
    setLog((l) => [{ t: new Date().toISOString(), sku, text: db ? `${email}: ${text}` : text }, ...l].slice(0, 100));
    db?.from("activity").insert({ user_email: email, sku, text }).then(fail(setErr));
  };
  const setEdit = (sku: string, p: Partial<Edit>) => {
    const n = { ...edits[sku], ...p };
    setEdits((x) => ({ ...x, [sku]: n }));
    db?.from("edits").upsert({ sku, qty: n.qty ?? null, status: n.status ?? null, updated_by: email, updated_at: new Date().toISOString() }).then(fail(setErr));
  };
  useEffect(() => {
    if (!db) return;
    const sb = db;
    const loadSnap = async () => {
      const { data } = await sb.from("snapshots").select("items,movement").order("created_at", { ascending: false }).limit(1);
      if (data?.[0]) { setItems(data[0].items as Item[]); setMove(data[0].movement as Movement | null); }
    };
    (async () => {
      await loadSnap();
      const [e, a] = await Promise.all([sb.from("edits").select("sku,qty,status"),
        sb.from("activity").select("created_at,user_email,sku,text").order("created_at", { ascending: false }).limit(100)]);
      if (e.data) setEdits(Object.fromEntries((e.data as EditRow[]).map((r) => [r.sku, { qty: r.qty ?? undefined, status: r.status ?? undefined }])));
      if (a.data) setLog((a.data as ActRow[]).map((r) => ({ t: r.created_at, sku: r.sku, text: `${r.user_email}: ${r.text}` })));
    })();
    const ch = sb.channel("team-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "edits" }, (p) => { const r = p.new as EditRow;
        if (r?.sku) setEdits((x) => ({ ...x, [r.sku]: { qty: r.qty ?? undefined, status: r.status ?? undefined } })); })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "activity" }, (p) => { const r = p.new as ActRow;
        if (r.user_email !== email) setLog((l) => [{ t: r.created_at, sku: r.sku, text: `${r.user_email}: ${r.text}` }, ...l].slice(0, 100)); })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "snapshots" }, () => { loadSnap(); })
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [email]);
  const rows = useMemo(() => analyse(items.map((i) => ({ ...i, orderStatus: edits[i.sku]?.status ?? i.orderStatus })), { growthPct, safetyPct }).map((r) => {
    const e = edits[r.sku] ?? {}; return { ...r, e, planned: /SUFFICIENT|SUBSTITUTE/.test(r.orderStatus) ? 0 : e.qty ?? r.suggested }; }), [items, edits, growthPct, safetyPct]);
  const cats = useMemo(() => ["All", ...Array.from(new Set(rows.map((r) => r.category))).sort()], [rows]);

  const byKpi = (r: R) => kpi === "stockout" ? r.status === "STOCKOUT" : kpi === "short" ? r.status === "CRITICAL" || r.status === "LOW"
    : kpi === "overstock" ? r.status === "OVERSTOCK" : kpi === "issues" ? r.issues.length > 0 : true;
  const shown = rows.filter((r) =>
    (cat === "All" || r.category === cat) &&
    (!q || (r.sku + r.description).toLowerCase().includes(q.toLowerCase())) && byKpi(r) &&
    (view === "actions" ? r.planned > 0 && ["STOCKOUT", "CRITICAL", "LOW"].includes(r.status) :
     view === "overstock" ? r.status === "OVERSTOCK" : view === "quality" ? r.issues.length > 0 : true))
    .sort((a, b) => (view === "overstock" ? b.gap - a.gap : b.planned - a.planned || b.sales - a.sales));

  const count = (f: (r: R) => boolean) => rows.filter(f).length;
  const kpis: { l: string; v: number; k: Kpi; bad?: boolean }[] = [
    { l: "SKUs tracked", v: rows.length, k: null },
    { l: "Stockouts with demand", v: count((r) => r.status === "STOCKOUT"), k: "stockout", bad: true },
    { l: "Critical or low", v: count((r) => r.status === "CRITICAL" || r.status === "LOW"), k: "short", bad: true },
    { l: "Overstocked", v: count((r) => r.status === "OVERSTOCK"), k: "overstock" },
    { l: "Data issues", v: count((r) => r.issues.length > 0), k: "issues" } ];

  async function upload(f: File | undefined) {
    if (!f) return; setErr("");
    const fd = new FormData(); fd.set("file", f);
    const res = await fetch("/api/upload", { method: "POST", body: fd }); const j = await res.json();
    if (!res.ok) return setErr(j.error);
    const mv = diff(items, j.items, { growthPct, safetyPct });
    setMove(mv); setFile(f); setItems(j.items); note("—", `Uploaded ${f.name}`);
    db?.from("snapshots").insert({ uploaded_by: email, filename: f.name, items: j.items, movement: mv }).then(fail(setErr));
  }

  async function report() {
    const fd = new FormData(); fd.set("rows", JSON.stringify(rows.map((r) => ({ sku: r.sku, stock: r.stock, qty: r.e.qty ?? (r.orderQty > 0 || !SHORTS.includes(r.status) ? r.orderQty : r.planned), status: r.orderStatus }))));
    if (file) fd.set("template", file);
    const res = await fetch("/api/report", { method: "POST", body: fd }); if (!res.ok) return setErr("Could not build the report.");
    const a = document.createElement("a"); a.href = URL.createObjectURL(await res.blob()); a.download = `BackToSchool_Report_${new Date().toISOString().slice(0, 10)}.xlsx`; a.click(); URL.revokeObjectURL(a.href);
  }

  function askAi() {
    setAi((a) => ({ ...a, open: true, busy: false, err: "", list: [...movementTips(move, log), ...insights(rows)] }));
  }

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-52 shrink-0 flex-col self-start overflow-y-auto border-r border-line bg-side p-4 lg:flex">
        <div className="mb-6 rounded-xl bg-white p-2"><Image src="/first-pack-logo.png" alt="First Pack" width={160} height={87} priority className="h-auto w-full" /></div>
        <nav className="flex flex-col gap-1" aria-label="Main">
          {NAV.map((n) => (
            <button key={n.id} onClick={() => { setView(n.id); setKpi(null); }} aria-current={view === n.id}
              className={`rounded-lg border-l-2 px-3 py-2 text-left text-sm ${view === n.id ? "border-brand bg-head text-white" : "border-transparent text-muted hover:text-white"}`}>
              {n.label}</button>))}
        </nav>
        <p className="mt-auto text-xs text-muted">Orders and Shipping are planned for the next release.</p>
      </aside>

      <main className="min-w-0 flex-1 p-4 lg:p-6">
        <nav className="sticky top-0 z-20 -mx-4 mb-4 flex items-center gap-2 overflow-x-auto bg-bg/95 px-4 py-2 backdrop-blur lg:hidden" aria-label="Views">
          <Image src="/first-pack-logo.png" alt="First Pack" width={160} height={87} className="h-8 w-auto shrink-0 rounded-md bg-white p-0.5" />{NAV.map((n) => (
          <button key={n.id} onClick={() => { setView(n.id); setKpi(null); }} aria-current={view === n.id}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-sm ${view === n.id ? "bg-head text-white" : "border border-line text-muted"}`}>{n.label}</button>))}</nav>
        <header className="mb-5 flex flex-wrap items-center gap-3">
          <h1 className="mr-auto w-full text-lg font-semibold sm:w-auto sm:text-xl">Back-To-School Inventory Planner</h1>
          <input aria-label="Search" placeholder="Search SKU or item" value={q} onChange={(e) => setQ(e.target.value)}
            className="w-full rounded-lg sm:w-56 border border-line bg-panel px-3 py-2 text-sm placeholder:text-muted" />
          <label className="cursor-pointer rounded-lg border border-brand px-3 py-1.5 text-sm text-brand hover:bg-brand/10 sm:px-4 sm:py-2">
            Upload report<input type="file" accept=".xlsx" hidden onChange={(e) => upload(e.target.files?.[0])} /></label>
          <button onClick={() => (ai.list.length || ai.busy ? setAi((a) => ({ ...a, open: !a.open })) : askAi())} className="rounded-lg border border-brand px-3 py-1.5 text-sm text-brand hover:bg-brand/10 sm:px-4 sm:py-2">Insights</button>
          <button onClick={report} className="rounded-lg border border-brand px-3 py-1.5 text-sm text-brand hover:bg-brand/10 sm:px-4 sm:py-2">Download report</button>
          {email && <button onClick={() => db?.auth.signOut()} className="text-xs text-muted underline">Sign out ({email})</button>}
        </header>
        {ai.open && <section aria-label="Insights" className="mb-5 rounded-xl border border-line bg-panel p-4">
          <div className="mb-3 flex items-center gap-3 text-xs text-muted"><h2 className="text-sm font-medium text-white">Insights</h2>
            {move ? `Last upload: ${move.restocked} restocked, ${move.newlyOutCount} new stockouts, ${move.recoveredCount} recovered.` : "No upload movement yet. Insights use current stock and your actions."}
            <button onClick={askAi} disabled={ai.busy} className="ml-auto text-brand underline disabled:opacity-50">{ai.busy ? "Analysing…" : "Refresh"}</button>
            <button onClick={() => setAi((a) => ({ ...a, open: false }))} aria-label="Close">✕</button></div>
          {ai.err && <p role="alert" className="mb-2 text-sm text-bad">{ai.err}</p>}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{ai.list.map((t) => <div key={t.title} className={`rounded-xl border p-3 ${TONE[t.tone] ?? TONE.info}`}><h3 className="text-sm font-medium">{t.title}</h3><p className="mt-1 text-xs text-muted">{t.text}</p></div>)}</div></section>}
        {err && <p role="alert" className="mb-3 rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{err}</p>}

        <section className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
          {kpis.map((k) => {
            const on = kpi === k.k && k.k !== null;
            return (
              <button key={k.l} aria-pressed={on} onClick={() => { setView("dashboard"); setKpi(on ? null : k.k); }}
                className={`rounded-xl border bg-panel p-4 text-left transition-colors hover:border-brand ${on ? "border-brand bg-head/40" : "border-line"}`}>
                <div className={`text-2xl font-semibold ${k.bad && k.v ? "text-bad" : ""}`}>{k.v.toLocaleString()}</div>
                <div className="text-xs text-muted">{k.l}</div></button>); })}
        </section>

        <section className="mb-3 flex flex-wrap items-center gap-4 text-sm">
          <select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)} className="rounded-lg border border-line bg-panel px-3 py-2">
            {cats.map((c) => <option key={c}>{c}</option>)}</select>
          <label className="flex items-center gap-2 text-muted">Growth %
            <input type="number" value={growthPct} onChange={(e) => setG(+e.target.value)} className="w-16 rounded-md border border-line bg-panel px-2 py-1 text-white" /></label>
          <label className="flex items-center gap-2 text-muted">Safety stock %
            <input type="number" value={safetyPct} onChange={(e) => setS(+e.target.value)} className="w-16 rounded-md border border-line bg-panel px-2 py-1 text-white" /></label>
          {kpi && <button onClick={() => setKpi(null)} className="rounded-lg border border-brand px-3 py-1 text-xs text-brand">Showing: {kpis.find((k) => k.k === kpi)?.l} ✕</button>}
          <span className="ml-auto text-muted">{shown.length.toLocaleString()} items</span>
        </section>

        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line p-10 text-center text-muted">Upload your Back To School report (.xlsx) to start planning.</p>
        ) : shown.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line p-10 text-center text-muted">Nothing matches. Clear the filter or search.</p>
          ) : (
          <><ul className="space-y-3 md:hidden" aria-label="Items">
            {shown.slice(0, limit).map((r) => <Card key={r.sku} r={r} showIssues={view === "quality" || kpi === "issues"} edit={(p) => setEdit(r.sku, p)} note={(t) => note(r.sku, t)} />)}
            {shown.length > limit && <li><button onClick={() => setLimit(limit + 40)} className="w-full rounded-xl border border-brand py-3 text-sm text-brand">Show more ({shown.length - limit} left)</button></li>}
          </ul>
          <div className="hidden overflow-x-auto rounded-xl border border-line bg-panel md:block lg:overflow-x-clip">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-200"><tr>
                {["SKU", "Title", "Category", "Nov–Feb sales", "Stock", "Cover", "Suggested order", "Order status", "Status"].map((h, i) =>
                  <th key={h} className={`${th} ${i > 2 && i < 7 ? "text-right" : ""} ${i === 0 || i === 2 ? "hidden xl:table-cell" : ""}`}>{h}</th>)}</tr></thead>
              <tbody>{shown.slice(0, 300).map((r) => <Line key={r.sku} r={r} showIssues={view === "quality" || kpi === "issues"} edit={(p) => setEdit(r.sku, p)} note={(t) => note(r.sku, t)} />)}</tbody>
            </table>
            {shown.length > 300 && <p className="p-3 text-xs text-muted">Showing the first 300. Use search or filters to narrow.</p>}
          </div></>)}
      </main>
    </div>
  );
}

function Line({ r, showIssues, edit, note }: { r: R; showIssues: boolean; edit: (p: Partial<Edit>) => void; note: (t: string) => void }) {
  return (
    <tr className="border-t border-line hover:bg-head/30">
      <td className="hidden px-2 py-2.5 text-muted xl:table-cell">{r.sku}</td>
      <td className="px-2 py-2.5 text-brand">{r.description}<div className="text-xs text-muted xl:hidden">{r.sku} · {r.category}</div>
        {r.substitute && <span className="ml-2 text-xs text-muted">use {r.substitute}</span>}
        {showIssues && <div className="text-xs text-warn">{r.issues.join(" · ")}</div>}</td>
      <td className="hidden px-2 py-2.5 text-muted xl:table-cell">{r.category}</td>
      <td className="px-2 py-2.5 text-right">{fmt(r.sales)}</td>
      <td className="px-2 py-2.5 text-right">{fmt(r.stock)}</td>
      <td className="px-2 py-2.5 text-right">{r.cover === null ? "—" : `${Math.round(r.cover * 100)}%`}</td>
      <td className="px-2 py-2.5 text-right"><input type="number" min={0} aria-label={`Suggested order ${r.sku}`} title={`System suggestion: ${r.suggested.toLocaleString()}`} value={r.planned}
        onChange={(e) => edit({ qty: e.target.value === "" ? undefined : +e.target.value })} onBlur={() => r.e.qty !== undefined && note(`Order quantity set to ${r.e.qty.toLocaleString()}`)}
        className={`${inp} w-24 text-right ${r.e.qty !== undefined ? "border-brand" : ""}`} /></td>
      <td className="px-2 py-2.5"><select aria-label={`Order status ${r.sku}`} value={r.orderStatus} onChange={(e) => { edit({ status: e.target.value }); note(`Status set to ${e.target.value || "none"}`); }} className={`${inp} max-w-[9.5rem] text-xs`}>
        {[...new Set(["", r.orderStatus, ...STATUSES])].map((x) => <option key={x} value={x}>{x || "—"}</option>)}</select></td>
      <td className="px-2 py-2.5"><span className={`rounded-full px-2.5 py-1 text-xs ${PILL[r.status]}`}>{r.status.replace(/_/g, " ").toLowerCase()}</span></td>
    </tr>);
}

function Card({ r, showIssues, edit, note }: { r: R; showIssues: boolean; edit: (p: Partial<Edit>) => void; note: (t: string) => void }) {
  const f = "mt-1 w-full rounded-lg border border-line bg-bg px-2 py-2 text-base text-white";
  return (
    <li className="rounded-xl border border-line bg-panel p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0"><div className="text-sm font-medium text-brand">{r.description}</div><div className="text-xs text-muted">{r.sku} · {r.category}</div></div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs ${PILL[r.status]}`}>{r.status.replace(/_/g, " ").toLowerCase()}</span>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        {[["Nov–Feb sales", fmt(r.sales)], ["Stock", fmt(r.stock)], ["Cover", r.cover === null ? "—" : `${Math.round(r.cover * 100)}%`]].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-bg/60 py-2"><dt className="text-[11px] text-muted">{k}</dt><dd className="text-sm font-medium">{v}</dd></div>))}
      </dl>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="text-xs text-muted">Suggested order
          <input type="number" min={0} inputMode="numeric" value={r.planned} title={`System suggestion: ${r.suggested.toLocaleString()}`}
            onChange={(e) => edit({ qty: e.target.value === "" ? undefined : +e.target.value })} onBlur={() => r.e.qty !== undefined && note(`Order quantity set to ${r.e.qty.toLocaleString()}`)}
            className={`${f} ${r.e.qty !== undefined ? "border-brand" : ""}`} /></label>
        <label className="text-xs text-muted">Order status
          <select value={r.orderStatus} onChange={(e) => { edit({ status: e.target.value }); note(`Status set to ${e.target.value || "none"}`); }} className={f}>
            {[...new Set(["", r.orderStatus, ...STATUSES])].map((x) => <option key={x} value={x}>{x || "—"}</option>)}</select></label>
      </div>
      {showIssues && r.issues.length > 0 && <p className="mt-2 text-xs text-warn">{r.issues.join(" · ")}</p>}
    </li>);
}
