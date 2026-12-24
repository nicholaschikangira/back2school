-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
create table snapshots (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  uploaded_by text, filename text,
  items jsonb not null,      -- the parsed report at upload time (history of every upload)
  movement jsonb             -- what changed compared with the previous upload
);
create table edits (
  sku text primary key,
  qty integer, status text,
  updated_by text, updated_at timestamptz not null default now()
);
create table activity (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_email text, sku text, text text
);
alter table snapshots enable row level security;
alter table edits enable row level security;
alter table activity enable row level security;
create policy "team read" on snapshots for select to authenticated using (true);
create policy "team add" on snapshots for insert to authenticated with check (true);
create policy "team read" on edits for select to authenticated using (true);
create policy "team add" on edits for insert to authenticated with check (true);
create policy "team change" on edits for update to authenticated using (true) with check (true);
create policy "team read" on activity for select to authenticated using (true);
create policy "team add" on activity for insert to authenticated with check (true);
alter publication supabase_realtime add table edits, activity, snapshots;

-- Table permissions for signed-in users (the policies above then limit rows)
grant usage on schema public to authenticated;
grant select, insert         on public.snapshots to authenticated;
grant select, insert, update on public.edits     to authenticated;
grant select, insert         on public.activity  to authenticated;
grant usage, select on all sequences in schema public to authenticated;
