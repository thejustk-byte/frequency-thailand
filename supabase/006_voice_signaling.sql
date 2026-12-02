begin;
create table public.voice_peers(
 id uuid primary key,room_id uuid not null references public.crew_rooms(id),
 topic_id uuid not null, user_id uuid not null default auth.uid() references auth.users(id),
 seen_at timestamptz not null default now(),
 foreign key(room_id,topic_id) references public.encrypted_topics(room_id,id)
);
create table public.voice_signals(
 id uuid primary key,room_id uuid not null,
 topic_id uuid not null,from_id uuid not null,to_id uuid not null,
 user_id uuid not null default auth.uid() references auth.users(id),
 iv text not null check(char_length(iv)=16),ciphertext text not null check(char_length(ciphertext) between 24 and 131072),
 version integer not null default 1 check(version=1),created_at timestamptz not null default now(),
 foreign key(room_id,topic_id) references public.encrypted_topics(room_id,id)
);
alter table public.voice_peers enable row level security;
alter table public.voice_signals enable row level security;
create policy "crew read voice peers" on public.voice_peers for select to authenticated using(exists(select 1 from public.crew_room_members m where m.room_id=voice_peers.room_id and m.user_id=auth.uid()));
create policy "own voice peers insert" on public.voice_peers for insert to authenticated with check(user_id=auth.uid() and exists(select 1 from public.crew_room_members m where m.room_id=voice_peers.room_id and m.user_id=auth.uid()));
create policy "own voice peers update" on public.voice_peers for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid() and exists(select 1 from public.crew_room_members m where m.room_id=voice_peers.room_id and m.user_id=auth.uid()));
create policy "own voice peers leave" on public.voice_peers for delete to authenticated using(user_id=auth.uid());
create policy "crew receive encrypted signals" on public.voice_signals for select to authenticated using(exists(select 1 from public.voice_peers p where p.id=voice_signals.to_id and p.user_id=auth.uid() and p.room_id=voice_signals.room_id and p.topic_id=voice_signals.topic_id));
create policy "own encrypted signals insert" on public.voice_signals for insert to authenticated with check(user_id=auth.uid() and exists(select 1 from public.voice_peers p where p.id=voice_signals.from_id and p.user_id=auth.uid() and p.room_id=voice_signals.room_id and p.topic_id=voice_signals.topic_id) and exists(select 1 from public.voice_peers p where p.id=voice_signals.to_id and p.room_id=voice_signals.room_id and p.topic_id=voice_signals.topic_id));
create policy "own signal cleanup" on public.voice_signals for delete to authenticated using(user_id=auth.uid());
grant select,insert,update,delete on public.voice_peers to authenticated;
grant select,insert,delete on public.voice_signals to authenticated;
create index voice_peers_room_topic on public.voice_peers(room_id,topic_id,seen_at);
create index voice_signals_receiver on public.voice_signals(to_id,created_at);
alter publication supabase_realtime add table public.voice_signals;
commit;