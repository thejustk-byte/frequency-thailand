-- Serialize joins per room so concurrent scans cannot exceed 13 devices.
create or replace function public.join_crew_room(p_invite_code text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare target_room_id uuid; member_count integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_invite_code is null or char_length(p_invite_code) < 8 or char_length(p_invite_code) > 64 then raise exception 'Invalid invite'; end if;
  select id into target_room_id from public.crew_rooms
    where invite_hash = encode(extensions.digest(p_invite_code, 'sha256'), 'hex') for update;
  if target_room_id is null then raise exception 'Room not found'; end if;
  if exists(select 1 from public.crew_room_members where room_id = target_room_id and user_id = auth.uid()) then return target_room_id; end if;
  select count(*) into member_count from public.crew_room_members where room_id = target_room_id;
  if member_count >= 13 then raise exception 'Crew is full (13 devices maximum)'; end if;
  insert into public.crew_room_members(room_id, user_id) values(target_room_id, auth.uid());
  return target_room_id;
end $$;
revoke all on function public.join_crew_room(text) from public;
grant execute on function public.join_crew_room(text) to authenticated;