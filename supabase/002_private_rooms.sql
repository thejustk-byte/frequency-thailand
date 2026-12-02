-- Silent Frequency: harden the relay with anonymous device identity + room membership.
-- Run after 001_crew_messages.sql. This does not delete the original table; it
-- removes browser access to it and moves the app to the secure tables below.

drop policy if exists "crew can read relay messages" on public.crew_messages;
drop policy if exists "crew can send relay messages" on public.crew_messages;
revoke all on public.crew_messages from anon, authenticated;

create table if not exists public.crew_rooms (
  id uuid primary key default gen_random_uuid(),
  invite_hash text not null unique check (char_length(invite_hash) = 64),
  created_at timestamptz not null default now()
);

create table if not exists public.crew_room_members (
  room_id uuid not null references public.crew_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.crew_messages_secure (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.crew_rooms(id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  sender text not null check (char_length(sender) between 1 and 32),
  body text not null check (char_length(body) between 1 and 240),
  created_at timestamptz not null default now()
);

create index if not exists crew_messages_secure_room_created_at_idx
  on public.crew_messages_secure(room_id, created_at desc);

alter table public.crew_rooms enable row level security;
alter table public.crew_room_members enable row level security;
alter table public.crew_messages_secure enable row level security;

create policy "members can see themselves"
  on public.crew_room_members for select to authenticated
  using (user_id = auth.uid());

create policy "members can read private messages"
  on public.crew_messages_secure for select to authenticated
  using (exists (
    select 1 from public.crew_room_members member
    where member.room_id = crew_messages_secure.room_id
      and member.user_id = auth.uid()
  ));

create policy "members can send private messages"
  on public.crew_messages_secure for insert to authenticated
  with check (
    created_by = auth.uid()
    and exists (
      select 1 from public.crew_room_members member
      where member.room_id = crew_messages_secure.room_id
        and member.user_id = auth.uid()
    )
  );

create or replace function public.create_crew_room(p_invite_code text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare new_room_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if char_length(p_invite_code) < 8 or char_length(p_invite_code) > 64 then raise exception 'Invalid room code'; end if;
  insert into public.crew_rooms(invite_hash)
    values (encode(extensions.digest(p_invite_code, 'sha256'), 'hex'))
    returning id into new_room_id;
  insert into public.crew_room_members(room_id, user_id) values (new_room_id, auth.uid());
  return new_room_id;
end;
$$;

create or replace function public.join_crew_room(p_invite_code text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare target_room_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select id into target_room_id from public.crew_rooms
    where invite_hash = encode(extensions.digest(p_invite_code, 'sha256'), 'hex');
  if target_room_id is null then raise exception 'Room not found'; end if;
  insert into public.crew_room_members(room_id, user_id)
    values (target_room_id, auth.uid()) on conflict do nothing;
  return target_room_id;
end;
$$;

revoke all on function public.create_crew_room(text) from public;
revoke all on function public.join_crew_room(text) from public;
grant execute on function public.create_crew_room(text) to authenticated;
grant execute on function public.join_crew_room(text) to authenticated;

grant select on public.crew_room_members to authenticated;
grant select, insert on public.crew_messages_secure to authenticated;

do $
begin
  alter publication supabase_realtime add table public.crew_messages_secure;
exception when duplicate_object then null;
end $$;
