begin;
create table public.crew_owners(user_id uuid primary key references auth.users(id));
alter table public.crew_owners enable row level security;
revoke all on public.crew_owners from anon,authenticated;
create table public.crew_email_approvals(
 room_id uuid not null references public.crew_rooms(id),
 email text not null check(email=lower(btrim(email)) and char_length(email) between 3 and 254),
 approved_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 primary key(room_id,email)
);
alter table public.crew_email_approvals enable row level security;
revoke all on public.crew_email_approvals from anon,authenticated;
create or replace function public.crew_owner()
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.crew_owners o join auth.users u on u.id=o.user_id
 where o.user_id=auth.uid() and u.email_confirmed_at is not null and not u.is_anonymous)
$$;
create or replace function public.crew_identity_approved(p_room_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select public.crew_owner() or exists(select 1 from auth.users u join public.crew_email_approvals a
 on a.email=lower(u.email) where u.id=auth.uid() and u.email_confirmed_at is not null
 and not u.is_anonymous and a.room_id=p_room_id)
$$;
alter policy "members can see themselves" on public.crew_room_members
 using(user_id=auth.uid() and public.crew_identity_approved(room_id));
create or replace function public.approve_crew_email(p_room_id uuid,p_email text)
returns void language plpgsql security definer set search_path='' as $$
declare e text:=lower(btrim(p_email)); n integer;
begin
 if not public.crew_owner() then raise exception 'Only the verified owner may approve members';end if;
 if e is null or char_length(e)>254 or e !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Enter a valid email address';end if;
 perform 1 from public.crew_rooms where id=p_room_id and encrypted for update;
 if not found then raise exception 'Encrypted crew not found';end if;
 if exists(select 1 from auth.users u join public.crew_owners o on o.user_id=u.id where lower(u.email)=e) then raise exception 'The owner already has access';end if;
 if exists(select 1 from public.crew_email_approvals where room_id=p_room_id and email=e) then return;end if;
 select count(*) into n from public.crew_email_approvals where room_id=p_room_id;
 if n>=12 then raise exception 'Crew is full: owner plus 12 approved emails';end if;
 insert into public.crew_email_approvals(room_id,email,approved_by) values(p_room_id,e,auth.uid());
end $$;
create or replace function public.list_crew_approvals(p_room_id uuid)
returns table(email text,created_at timestamptz) language plpgsql security definer set search_path='' as $$
begin
 if not public.crew_owner() then raise exception 'Only the verified owner may view approved emails';end if;
 return query select a.email,a.created_at from public.crew_email_approvals a where a.room_id=p_room_id order by a.created_at;
end $$;
create or replace function public.create_encrypted_crew(p_invite_code text)
returns uuid language plpgsql security definer set search_path='' as $$
declare r uuid;
begin
 if not public.crew_owner() then raise exception 'Only the verified owner may create a crew';end if;
 if p_invite_code is null or char_length(p_invite_code)<>48 then raise exception 'Invalid invitation';end if;
 insert into public.crew_rooms(invite_hash,encrypted) values(encode(extensions.digest(p_invite_code,'sha256'),'hex'),true) returning id into r;
 insert into public.crew_room_members(room_id,user_id) values(r,auth.uid());return r;
end $$;
create or replace function public.join_crew_room(p_invite_code text)
returns uuid language plpgsql security definer set search_path='' as $$
declare r uuid;u auth.users%rowtype;
begin
 select * into u from auth.users where id=auth.uid();
 if u.id is null or u.is_anonymous or u.email_confirmed_at is null then raise exception 'Sign in with your verified, owner-approved email first';end if;
 if p_invite_code is null or char_length(p_invite_code)<>48 then raise exception 'Invalid invitation';end if;
 select id into r from public.crew_rooms where invite_hash=encode(extensions.digest(p_invite_code,'sha256'),'hex') and encrypted for update;
 if r is null then raise exception 'Encrypted crew not found';end if;
 if not public.crew_identity_approved(r) then raise exception 'Your email has not been approved for this crew. Ask the owner';end if;
 insert into public.crew_room_members(room_id,user_id) values(r,auth.uid()) on conflict do nothing;return r;
end $$;
revoke all on function public.create_crew_room(text) from public,anon,authenticated;
revoke all on function public.crew_owner(),public.crew_identity_approved(uuid),public.approve_crew_email(uuid,text),public.list_crew_approvals(uuid),public.create_encrypted_crew(text),public.join_crew_room(text) from public,anon;
grant execute on function public.crew_owner(),public.crew_identity_approved(uuid),public.approve_crew_email(uuid,text),public.list_crew_approvals(uuid),public.create_encrypted_crew(text),public.join_crew_room(text) to authenticated;
commit;
