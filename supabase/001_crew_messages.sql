-- Silent Frequency: first real-time text relay
-- Run once in Supabase Dashboard → SQL Editor.
create table if not exists public.crew_messages (
  id uuid primary key default gen_random_uuid(),
  room_code text not null check (char_length(room_code) between 4 and 64),
  sender text not null check (char_length(sender) between 1 and 32),
  body text not null check (char_length(body) between 1 and 240),
  created_at timestamptz not null default now()
);

create index if not exists crew_messages_room_created_at_idx
  on public.crew_messages (room_code, created_at desc);

alter table public.crew_messages enable row level security;

-- This is an intentionally small, invite-code test relay. A room code selects a
-- shared stream; it is not encryption or identity verification. Do not use it
-- for sensitive information. Replace these policies before a wider launch.
drop policy if exists "crew can read relay messages" on public.crew_messages;
create policy "crew can read relay messages"
  on public.crew_messages for select to anon
  using (true);

drop policy if exists "crew can send relay messages" on public.crew_messages;
create policy "crew can send relay messages"
  on public.crew_messages for insert to anon
  with check (
    char_length(room_code) between 4 and 64
    and char_length(sender) between 1 and 32
    and char_length(body) between 1 and 240
  );

-- Enable Postgres Changes for the table (safe to re-run only if it was not
-- already added; use the Dashboard publication UI if this reports duplicate).
alter publication supabase_realtime add table public.crew_messages;
