import { NextResponse } from "next/server";
export const runtime = "nodejs";
const SYSTEM = `You are an inventory analyst for First Pack's back-to-school stock. Use only the JSON you are given and never invent numbers.
Write 5 or 6 insights. Start with movement since the last upload (restocks, new stockouts, recoveries, sales change) and the team's recent actions (orders approved, statuses and quantities changed). If there is no movement yet, say so in one insight and move on to current risks.
Each text is at most two sentences, names specific SKUs and numbers, and ends with the action to take.
Reply with a JSON array only, no prose and no code fences: [{"tone":"bad"|"warn"|"info"|"good","title":"...","text":"..."}]`;
export async function POST(req: Request) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return NextResponse.json({ error: "Add ANTHROPIC_API_KEY to .env.local and restart the server to turn on AI insights." }, { status: 501 });
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", { method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5", max_tokens: 1500, system: SYSTEM,
        messages: [{ role: "user", content: JSON.stringify(await req.json()) }] }) });
    const j = await res.json();
    if (!res.ok) return NextResponse.json({ error: j?.error?.message ?? "The AI service returned an error." }, { status: 502 });
    const text: string = (j.content ?? []).map((b: { text?: string }) => b.text ?? "").join("").replace(/```json|```/g, "").trim();
    return NextResponse.json({ insights: JSON.parse(text) });
  } catch { return NextResponse.json({ error: "Could not read the AI response. Try again." }, { status: 502 }); }
}
