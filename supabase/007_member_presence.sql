begin;
create table public.crew_presence (
 id uuid primary key,
 room_id uuid not null references public.crew_rooms(id),
 user_id uuid not null default auth.uid() references auth.users(id),
 activity text not null check(activity in ('online','away')),
 seen_at timestamptz not null default now(),
 iv text not null check(char_length(iv)=16),
 ciphertext text not null check(char_length(ciphertext) between 24 and 2048),
 version integer not null default 1 check(version=1)
);
alter table public.crew_presence enable row level security;
create policy "crew read encrypted presence" on public.crew_presence for select to authenticated
using(exists(select 1 from public.crew_room_members m where m.room_id=crew_presence.room_id and m.user_id=auth.uid()));
create policy "own presence insert" on public.crew_presence for insert to authenticated
with check(user_id=auth.uid() and exists(select 1 from public.crew_room_members m where m.room_id=crew_presence.room_id and m.user_id=auth.uid()));
create policy "own presence update" on public.crew_presence for update to authenticated
using(user_id=auth.uid()) with check(user_id=auth.uid() and exists(select 1 from public.crew_room_members m where m.room_id=crew_presence.room_id and m.user_id=auth.uid()));
create or replace function public.stamp_presence()
returns trigger language plpgsql set search_path=public as $$
begin new.seen_at=now();return new;end $$;
create trigger stamp_presence_time before insert or update on public.crew_presence for each row execute function public.stamp_presence();
grant select,insert,update on public.crew_presence to authenticated;
create index crew_presence_room on public.crew_presence(room_id,seen_at);
alter publication supabase_realtime add table public.crew_presence;
commit;