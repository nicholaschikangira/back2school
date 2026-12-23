# Back-To-School Inventory Planner (First Pack)

Next.js 14 · TypeScript · Tailwind CSS · SheetJS

```bash
npm install
npm run dev     # http://localhost:3000
```

Loads `data/BackToSchool_Report.xlsx` on start; use **Upload report** for a newer file (save it in Excel first so formula values are cached).

- `src/lib/analytics.ts` stock health and suggested-order formula
- `src/lib/insights.ts` rule-based insights shown on the dashboard
- `src/lib/export.ts` Excel/CSV exports
- `src/components/Planner.tsx` all views. Manual edits (planned qty, status, supplier, note, ETA, received) save in browser localStorage, keyed by SKU.

Suggested = sales x (1+growth) x (1+safety) - stock - already ordered.

Insights are rule-based and free: no API key or paid service is used.

## Shared database and logins (Supabase, free tier)

1. Create a free project at https://supabase.com.
2. SQL Editor -> paste `supabase/schema.sql` -> Run.
3. Authentication -> Sign In / Providers -> turn **off** "Allow new users to sign up". Then add your team under Authentication -> Users -> Add user (email and password).
4. Project Settings -> API: copy the Project URL and the anon public key into `.env.local` (copy `.env.example`):
   `NEXT_PUBLIC_SUPABASE_URL=...` and `NEXT_PUBLIC_SUPABASE_ANON_KEY=...`
5. Restart `npm run dev`.

Without these keys the app still works in single-browser mode. With them, everyone signs in and shares uploads, edits and the activity log live.
