"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import Planner from "./Planner";
import { supabase } from "@/lib/supabase";
import type { Item } from "@/lib/types";

function Login() {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    const { error } = await supabase!.auth.signInWithPassword({ email, password });
    if (error) setErr(error.message); setBusy(false);
  }
  const f = "w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-white placeholder:text-muted";
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border border-line bg-panel p-6">
        <div className="rounded-xl bg-white p-2"><Image src="/first-pack-logo.png" alt="First Pack" width={160} height={87} priority className="mx-auto h-auto w-40" /></div>
        <h1 className="text-lg font-semibold">Back-To-School Inventory Planner</h1>
        <label className="block text-xs text-muted">Email<input className={`${f} mt-1`} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="block text-xs text-muted">Password<input className={`${f} mt-1`} type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {err && <p role="alert" className="text-sm text-bad">{err}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-brand py-2 text-sm font-medium text-bg disabled:opacity-50">{busy ? "Signing in…" : "Sign in"}</button>
        <p className="text-xs text-muted">Accounts are created by your administrator.</p>
      </form>
    </main>);
}

export default function App({ initial }: { initial: Item[] }) {
  const [email, setEmail] = useState<string | undefined>(undefined); // undefined = loading, "" = signed out
  useEffect(() => {
    if (!supabase) { setEmail(""); return; }
    supabase.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? ""));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setEmail(s?.user.email ?? ""));
    return () => data.subscription.unsubscribe();
  }, []);
  if (email === undefined) return <p className="p-10 text-muted">Loading…</p>;
  if (supabase && email === "") return <Login />;
  return <Planner key={email} initial={initial} email={supabase ? email : null} />;
}
