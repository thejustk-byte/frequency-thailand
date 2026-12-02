begin;
-- All fixtures, memberships, approvals and test accounts are rolled back.
insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role) values
 ('11111111-1111-4111-8111-111111111111','frequency-approved@example.invalid',now(),false,'authenticated','authenticated'),
 ('22222222-2222-4222-8222-222222222222','frequency-unapproved@example.invalid',now(),false,'authenticated','authenticated'),
 ('33333333-3333-4333-8333-333333333333','frequency-unverified@example.invalid',null,false,'authenticated','authenticated'),
 ('44444444-4444-4444-8444-444444444444',null,null,true,'authenticated','authenticated');
select set_config('frequency.test_owner',(select user_id::text from public.crew_owners limit 1),true);
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('frequency.test_owner'),true);
do $$ declare r uuid;c text;blocked boolean:=false;begin
 if not public.crew_owner() then raise exception 'FAIL owner recognition';end if;
 c:=replace(gen_random_uuid()::text,'-','')||substr(replace(gen_random_uuid()::text,'-',''),1,16);
 r:=public.create_encrypted_crew(c);
 insert into public.encrypted_topics(id,room_id,iv,ciphertext) values(r,r,repeat('a',16),repeat('b',24));
 insert into public.encrypted_messages(id,room_id,topic_id,iv,ciphertext) values(gen_random_uuid(),r,r,repeat('a',16),repeat('b',24));
 perform set_config('frequency.test_room',r::text,true);perform set_config('frequency.test_code',c,true);
 perform public.approve_crew_email(r,' Frequency-Approved@Example.Invalid ');
 perform public.approve_crew_email(r,'frequency-unverified@example.invalid');
 perform public.approve_crew_email(r,'frequency-approved@example.invalid');
 for i in 3..12 loop perform public.approve_crew_email(r,'test-'||i||'@example.invalid');end loop;
 if (select count(*) from public.list_crew_approvals(r))<>12 then raise exception 'FAIL approval normalization/duplicate handling';end if;
 begin perform public.approve_crew_email(r,'thirteenth@example.invalid');exception when others then if sqlerrm like 'Crew is full:%' then blocked:=true;else raise;end if;end;
 if not blocked then raise exception 'FAIL member cap';end if;
end $$;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$ declare r uuid:=current_setting('frequency.test_room')::uuid;blocked boolean:=false;begin
 if public.crew_owner() then raise exception 'FAIL member became owner';end if;
 if not public.crew_identity_approved(r) then raise exception 'FAIL approved identity';end if;
 if public.join_crew_room(current_setting('frequency.test_code'))<>r then raise exception 'FAIL approved join';end if;
 if not exists(select 1 from public.crew_room_members where room_id=r) then raise exception 'FAIL approved self membership RLS';end if;
 if not exists(select 1 from public.encrypted_topics where room_id=r) or not exists(select 1 from public.encrypted_messages where room_id=r) then raise exception 'FAIL approved content access';end if;
 begin perform public.approve_crew_email(r,'attacker@example.invalid');exception when others then if sqlerrm like 'Only the verified owner%' then blocked:=true;else raise;end if;end;
 if not blocked then raise exception 'FAIL nonowner approval';end if;
 blocked:=false;
 begin perform public.create_encrypted_crew(repeat('f',48));exception when others then if sqlerrm like 'Only the verified owner%' then blocked:=true;else raise;end if;end;
 if not blocked then raise exception 'FAIL nonowner creation';end if;
 blocked:=false;
 begin perform * from public.list_crew_approvals(r);exception when others then if sqlerrm like 'Only the verified owner%' then blocked:=true;else raise;end if;end;
 if not blocked then raise exception 'FAIL email list privacy';end if;
end $$;
-- Give the unapproved user a pre-existing membership, as old clients had.
reset role;
insert into public.crew_room_members(room_id,user_id) values(current_setting('frequency.test_room')::uuid,'22222222-2222-4222-8222-222222222222');
set local role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
do $$ declare r uuid:=current_setting('frequency.test_room')::uuid;blocked boolean:=false;begin
 if public.crew_identity_approved(r) then raise exception 'FAIL unapproved identity';end if;
 if exists(select 1 from public.crew_room_members where room_id=r) then raise exception 'FAIL stale membership authorizes';end if;
 if exists(select 1 from public.encrypted_topics where room_id=r) then raise exception 'FAIL unauthorized topic read';end if;
 begin perform public.join_crew_room(current_setting('frequency.test_code'));exception when others then if sqlerrm like 'Your email has not been approved%' then blocked:=true;else raise;end if;end;
 if not blocked then raise exception 'FAIL unapproved join';end if;
end $$;
select set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
do $$ declare r uuid:=current_setting('frequency.test_room')::uuid;blocked boolean:=false;begin
 if public.crew_identity_approved(r) then raise exception 'FAIL unverified allowed';end if;
 begin perform public.join_crew_room(current_setting('frequency.test_code'));exception when others then if sqlerrm like 'Sign in with your verified%' then blocked:=true;else raise;end if;end;
 if not blocked then raise exception 'FAIL unverified join';end if;
end $$;
select set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true);
do $$ declare blocked boolean:=false;begin
 if public.crew_owner() then raise exception 'FAIL anonymous owner';end if;
 if exists(select 1 from public.encrypted_messages) then raise exception 'FAIL anonymous message access';end if;
 begin perform public.join_crew_room(current_setting('frequency.test_code'));exception when others then if sqlerrm like 'Sign in with your verified%' then blocked:=true;else raise;end if;end;
 if not blocked then raise exception 'FAIL anonymous join';end if;
end $$;
rollback;
select 'PASS: owner-only approvals, normalized emails, 12-member cap, approved join, nonowner creation/list/approval denied, stale membership denied, unverified/anonymous denied; all fixtures rolled back' as access_tests;
