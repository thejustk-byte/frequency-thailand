begin;
create table if not exists public.crew_topics (
 room_id uuid not null references public.crew_rooms(id) on delete cascade,
 name text not null check (char_length(name) between 1 and 48 and name = btrim(name)),
 created_at timestamptz not null default now(),
 primary key (room_id, name)
);
alter table public.crew_topics enable row level security;
create policy "members read crew topics" on public.crew_topics for select to authenticated
using (exists(select 1 from public.crew_room_members m where m.room_id=crew_topics.room_id and m.user_id=auth.uid()));
create policy "members create crew topics" on public.crew_topics for insert to authenticated
with check (exists(select 1 from public.crew_room_members m where m.room_id=crew_topics.room_id and m.user_id=auth.uid()));
grant select, insert on public.crew_topics to authenticated;
insert into public.crew_topics(room_id,name)
select r.id, t.name from public.crew_rooms r cross join (values ('General'),('Tomorrowland'),('Chiang Mai')) t(name)
on conflict do nothing;
create or replace function public.seed_crew_topics()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 insert into public.crew_topics(room_id,name) values(new.id,'General'),(new.id,'Tomorrowland'),(new.id,'Chiang Mai');
 return new;
end $$;
revoke all on function public.seed_crew_topics() from public;
create trigger seed_topics_after_room after insert on public.crew_rooms for each row execute function public.seed_crew_topics();
alter table public.crew_messages_secure add column if not exists topic text not null default 'General';
alter table public.crew_messages_secure add constraint crew_messages_topic_fk foreign key(room_id,topic) references public.crew_topics(room_id,name);
create index if not exists crew_messages_topic_time_idx on public.crew_messages_secure(room_id,topic,created_at desc);
do $$ begin alter publication supabase_realtime add table public.crew_topics; exception when duplicate_object then null; end $$;
commit;