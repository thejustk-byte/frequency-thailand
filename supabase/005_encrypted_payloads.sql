begin;
alter table public.crew_rooms add column if not exists encrypted boolean not null default false;
create or replace function public.create_encrypted_crew(p_invite_code text)
returns uuid language plpgsql security definer set search_path=public,extensions as $$
declare r uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_invite_code is null or char_length(p_invite_code) <> 48 then raise exception 'Invalid invitation'; end if;
 insert into public.crew_rooms(invite_hash,encrypted) values(encode(extensions.digest(p_invite_code,'sha256'),'hex'),true) returning id into r;
 insert into public.crew_room_members(room_id,user_id) values(r,auth.uid());
 return r;
end $$;
revoke all on function public.create_encrypted_crew(text) from public;
grant execute on function public.create_encrypted_crew(text) to authenticated;
create table public.encrypted_topics(
 id uuid primary key,
 room_id uuid not null references public.crew_rooms(id),
 iv text not null check(char_length(iv)=16),
 ciphertext text not null check(char_length(ciphertext) between 24 and 2048),
 version integer not null default 1 check(version=1),
 created_at timestamptz not null default now(),
 unique(room_id,id)
);
create table public.encrypted_messages(
 id uuid primary key,
 room_id uuid not null,
 topic_id uuid not null,
 created_by uuid not null default auth.uid() references auth.users(id),
 iv text not null check(char_length(iv)=16),
 ciphertext text not null check(char_length(ciphertext) between 24 and 8192),
 version integer not null default 1 check(version=1),
 created_at timestamptz not null default now(),
 foreign key(room_id,topic_id) references public.encrypted_topics(room_id,id)
);
alter table public.encrypted_topics enable row level security;
alter table public.encrypted_messages enable row level security;
create policy "members read encrypted topics" on public.encrypted_topics for select to authenticated using(exists(select 1 from public.crew_room_members m where m.room_id=encrypted_topics.room_id and m.user_id=auth.uid()));
create policy "members insert encrypted topics" on public.encrypted_topics for insert to authenticated with check(exists(select 1 from public.crew_room_members m where m.room_id=encrypted_topics.room_id and m.user_id=auth.uid()));
create policy "members read encrypted messages" on public.encrypted_messages for select to authenticated using(exists(select 1 from public.crew_room_members m where m.room_id=encrypted_messages.room_id and m.user_id=auth.uid()));
create policy "members insert encrypted messages" on public.encrypted_messages for insert to authenticated with check(created_by=auth.uid() and exists(select 1 from public.crew_room_members m where m.room_id=encrypted_messages.room_id and m.user_id=auth.uid()));
grant select,insert on public.encrypted_topics,public.encrypted_messages to authenticated;
create index on public.encrypted_messages(room_id,topic_id,created_at desc);
alter publication supabase_realtime add table public.encrypted_topics, public.encrypted_messages;
-- Prevent old clients writing readable messages into newly encrypted crews.
drop policy "members can send private messages" on public.crew_messages_secure;
create policy "members can send private messages" on public.crew_messages_secure for insert to authenticated
with check(created_by=auth.uid() and exists(select 1 from public.crew_room_members m join public.crew_rooms r on r.id=m.room_id where m.room_id=crew_messages_secure.room_id and m.user_id=auth.uid() and not r.encrypted));
-- RLS on crew_rooms otherwise hides all rows; allow members to inspect safe room metadata only.
grant select(id,encrypted) on public.crew_rooms to authenticated;
create policy "members read room flags" on public.crew_rooms for select to authenticated
using(exists(select 1 from public.crew_room_members m where m.room_id=crew_rooms.id and m.user_id=auth.uid()));
commit;