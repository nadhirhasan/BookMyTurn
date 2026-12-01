-- Groomio v2 customer API and queue engine tests. Runs after migrations and seeds as the
-- database administrator; switches into the real anon/authenticated roles. Rolled back.
begin;
set local client_min_messages = warning;

create temp table ctx (k text primary key, v text);
grant all on ctx to anon, authenticated;
create function pg_temp.put(k text, v text) returns void language sql as $$
  insert into ctx values (k, v) on conflict (k) do update set v = excluded.v $$;
create function pg_temp.get(k text) returns text language sql as $$ select v from ctx where ctx.k = $1 $$;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if; end $$;
create function pg_temp.fails(stmt text, expected text) returns void language plpgsql as $$
begin
  execute stmt;
  raise exception 'FAILED: expected error % from %', expected, stmt;
exception when others then
  if sqlerrm like 'FAILED:%' then raise; end if;
  if position(expected in sqlerrm) = 0 then raise exception 'FAILED: expected %, got % (%)', expected, sqlerrm, stmt; end if;
end $$;
create function pg_temp.as_anon() returns void language sql as $$
  select set_config('request.jwt.claims', '{"role":"anon"}', true) $$;
create function pg_temp.as_user(id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated')::text, true) $$;
create function pg_temp.c(action text, data jsonb default '{}') returns jsonb language sql as $$
  select public.groomio_customer(action, data) $$;

-- Fixtures: two customers, an always-open branch, a moveback branch.
insert into auth.users (id, email, raw_user_meta_data) values
  ('c0ffee00-0000-4000-8000-000000000001', 'amal.ci@example.invalid', '{"name":"Amal Perera","role":"owner"}'),
  ('c0ffee00-0000-4000-8000-000000000002', 'bina.ci@example.invalid', '{"name":"Bina"}');
update groomio_private.branches set opens_at = '00:00', closes_at = '23:59:59'
where slug in ('royal-salon-akurana', 'fade-lab-dehiwala', 'kumar-salon-akurana');
update groomio_private.branches set late_policy = 'moveback' where slug = 'fade-lab-dehiwala';
update groomio_private.branches set opens_at = '00:00', closes_at = '00:00:01' where slug = 'crown-blade-nugegoda';

-- Profile provisioning copies only the display name.
select pg_temp.check((select display_name from groomio_private.profiles where user_id = 'c0ffee00-0000-4000-8000-000000000001') = 'Amal Perera', 'profile name provisioned');
select pg_temp.check(not exists (select 1 from groomio_private.staff where user_id = 'c0ffee00-0000-4000-8000-000000000001'), 'metadata grants no role');

-- 1. Client roles cannot touch private tables or engine functions.
set local role anon;
select pg_temp.as_anon();
select pg_temp.fails('select count(*) from groomio_private.queue_entries', 'permission denied');
select pg_temp.fails('select groomio_private.arrival_code(gen_random_uuid(), 1::smallint)', 'permission denied');
reset role;
set local role authenticated;
select pg_temp.fails('select count(*) from groomio_private.branches', 'permission denied');
select pg_temp.fails('select * from groomio_private.engine_leave(gen_random_uuid())', 'permission denied');
reset role;

-- 2. Public listings: active salons, no customer data.
set local role anon;
select pg_temp.as_anon();
select pg_temp.check(jsonb_array_length(public.groomio_salons()) = 11, 'eleven demo salons listed');
select pg_temp.check((select s ->> 'name' from jsonb_array_elements(public.groomio_salons()) s where s ->> 'slug' = 'royal-salon-akurana') = 'Royal Salon — Akurana', 'salon name format');
select pg_temp.check((select (s ->> 'open')::boolean from jsonb_array_elements(public.groomio_salons()) s where s ->> 'slug' = 'urban-edge-mount-lavinia') = false, 'closed salon reported closed');
select pg_temp.check(public.groomio_salon('royal-salon-akurana') -> 'barbers' @> '[{"name":"Imran Hussain","status":"break"}]', 'barber on break shown');
select pg_temp.check(jsonb_array_length(public.groomio_salon('royal-salon-akurana') -> 'barbers') = 3, 'only barbers listed');
select pg_temp.check(jsonb_array_length(public.groomio_salon('royal-salon-akurana') -> 'siblings') = 3, 'sibling branches listed');
select pg_temp.check(jsonb_array_length(public.groomio_hairstyles() -> 'styles') = 99, 'catalogue has 99 styles');
select pg_temp.fails($$select public.groomio_salon('no-such-salon')$$, 'not_found');

-- 3. Guest joins: token, private key, six-digit code and 20-minute deadline.
select pg_temp.put('svc', (select s ->> 'id' from jsonb_array_elements(public.groomio_salon('royal-salon-akurana') -> 'services') s where s ->> 'code' = 'haircut'));
select pg_temp.put('g1', pg_temp.c('join', jsonb_build_object('branch', 'royal-salon-akurana', 'service', pg_temp.get('svc'),
  'barber', 'any', 'style', 'taper-mid-taper-fade', 'notes', 'Keep the top longer', 'name', '')) :: text);
select pg_temp.check(pg_temp.get('g1')::jsonb ->> 'key' ~ '^[A-HJKMNP-Z2-9]{6}$', 'private key format');
select pg_temp.check(pg_temp.get('g1')::jsonb #>> '{ticket,token}' = 'UN001', 'first token is UN001');
select pg_temp.check(pg_temp.get('g1')::jsonb #>> '{ticket,status}' = 'not_arrived', 'remote entry starts not arrived');
select pg_temp.check(pg_temp.get('g1')::jsonb #>> '{ticket,name}' = 'Guest Customer', 'guest default name');
select pg_temp.check(pg_temp.get('g1')::jsonb #>> '{ticket,code}' ~ '^[0-9]{6}$', 'six-digit arrival code');
select pg_temp.check(abs(extract(epoch from ((pg_temp.get('g1')::jsonb #>> '{ticket,deadline}')::timestamptz - now())) - 1200) < 5, 'deadline is 20 minutes');
select pg_temp.put('g1id', pg_temp.get('g1')::jsonb #>> '{ticket,id}');
select pg_temp.put('g1key', pg_temp.get('g1')::jsonb ->> 'key');
select pg_temp.put('g1code', pg_temp.get('g1')::jsonb #>> '{ticket,code}');

select pg_temp.put('g2', pg_temp.c('join', jsonb_build_object('branch', 'royal-salon-akurana', 'service', pg_temp.get('svc'), 'name', 'Kasun'))::text);
select pg_temp.check(pg_temp.get('g2')::jsonb #>> '{ticket,token}' = 'UN002', 'tokens are sequential');
select pg_temp.check((pg_temp.get('g2')::jsonb #>> '{ticket,ahead}')::int = 1, 'one customer ahead');
select pg_temp.check(pg_temp.get('g2')::jsonb #> '{ticket,lane}' = '[{"me":false,"label":"001","serving":false},{"me":true,"label":"You","serving":false}]', 'lane shows tokens only');
select pg_temp.check(pg_temp.get('g2')::jsonb #>> '{ticket,code}' <> pg_temp.get('g1code'), 'codes differ within branch');
select pg_temp.put('g2id', pg_temp.get('g2')::jsonb #>> '{ticket,id}');
select pg_temp.put('g2key', pg_temp.get('g2')::jsonb ->> 'key');
select pg_temp.put('g2code', pg_temp.get('g2')::jsonb #>> '{ticket,code}');

-- Public salon data shows the queue count but never customers or codes.
select pg_temp.check((select (s ->> 'queue')::int from jsonb_array_elements(public.groomio_salons()) s where s ->> 'slug' = 'royal-salon-akurana') = 2, 'queue count');
select pg_temp.check(position(pg_temp.get('g1code') in public.groomio_salons()::text) = 0 and position('Kasun' in public.groomio_salon('royal-salon-akurana')::text) = 0, 'no private data in listings');

-- Closed branch and invalid service are refused.
select pg_temp.fails($$select pg_temp.c('join', jsonb_build_object('branch', 'crown-blade-nugegoda', 'service', (select s ->> 'id' from jsonb_array_elements(public.groomio_salon('crown-blade-nugegoda') -> 'services') s limit 1)))$$, 'branch_closed');
select pg_temp.fails($$select pg_temp.c('join', jsonb_build_object('branch', 'royal-salon-akurana', 'service', gen_random_uuid()))$$, 'service_unavailable');

-- 4. Private access: the key opens the ticket; the token or another identity does not.
select pg_temp.check(pg_temp.c('ticket', jsonb_build_object('id', pg_temp.get('g1id'), 'key', pg_temp.get('g1key'))) ->> 'token' = 'UN001', 'key opens ticket');
select pg_temp.fails($$select pg_temp.c('ticket', jsonb_build_object('id', pg_temp.get('g1id'), 'key', pg_temp.get('g2key')))$$, 'not_found');
select pg_temp.fails($$select pg_temp.c('ticket', jsonb_build_object('id', pg_temp.get('g1id')))$$, 'not_found');
reset role;
set local role authenticated;
select pg_temp.as_user('c0ffee00-0000-4000-8000-000000000002');
select pg_temp.fails($$select pg_temp.c('ticket', jsonb_build_object('id', pg_temp.get('g1id')))$$, 'not_found');
reset role;

-- Reopen needs token and key; five wrong keys lock that token for five minutes.
set local role anon;
select pg_temp.as_anon();
select pg_temp.check(pg_temp.c('reopen', jsonb_build_object('token', 'un002', 'key', lower(pg_temp.get('g2key')))) #>> '{ticket,id}' = pg_temp.get('g2id'), 'reopen with token and key');
select pg_temp.check(pg_temp.c('reopen', jsonb_build_object('token', 'UN001', 'key', pg_temp.get('g2key'))) ->> 'reason' = 'mismatch', 'wrong pair refused');
select pg_temp.c('reopen', jsonb_build_object('token', 'UN001', 'key', 'AAAAAA')) from generate_series(1, 4);
select pg_temp.check(pg_temp.c('reopen', jsonb_build_object('token', 'UN001', 'key', pg_temp.get('g1key'))) ->> 'reason' = 'locked', 'token locked after five failures');
reset role;

-- 5. Arrival verification: attempt limit, replay prevention, branch lockout.
select pg_temp.put('aku', (select id::text from groomio_private.branches where slug = 'royal-salon-akurana'));
select pg_temp.check(groomio_private.engine_verify(pg_temp.get('aku')::uuid, '12a456', null, 'Test') ->> 'reason' = 'format', 'code must be six digits');
select pg_temp.check((groomio_private.engine_verify(pg_temp.get('aku')::uuid, lpad(((pg_temp.get('g1code')::int + 1) % 1000000)::text, 6, '0'), pg_temp.get('g1id')::uuid, 'Test') ->> 'left')::int = 4, 'four attempts left');
select pg_temp.check((groomio_private.engine_verify(pg_temp.get('aku')::uuid, pg_temp.get('g2code'), pg_temp.get('g1id')::uuid, 'Test') ->> 'left')::int = 3, 'right code for the wrong customer is refused');
select pg_temp.check((groomio_private.engine_verify(pg_temp.get('aku')::uuid, pg_temp.get('g1code'), pg_temp.get('g1id')::uuid, 'Test') ->> 'ok')::boolean, 'correct code verifies');
select pg_temp.check((select status from groomio_private.queue_entries where id = pg_temp.get('g1id')::uuid) = 'arrived', 'status arrived');
select pg_temp.check((select arrival_code_hash is null and arrived_at is not null from groomio_private.queue_entries where id = pg_temp.get('g1id')::uuid), 'code invalidated, arrival recorded');
select pg_temp.check((groomio_private.engine_verify(pg_temp.get('aku')::uuid, pg_temp.get('g1code'), null, 'Test') ->> 'reason') = 'mismatch', 'code cannot be reused');
select groomio_private.engine_verify(pg_temp.get('aku')::uuid, '000000', null, 'Test') from generate_series(1, 3);
select pg_temp.check(groomio_private.engine_verify(pg_temp.get('aku')::uuid, '000001', null, 'Test') ->> 'reason' = 'locked_now', 'fifth failure locks');
select pg_temp.check(groomio_private.engine_verify(pg_temp.get('aku')::uuid, pg_temp.get('g2code'), null, 'Test') ->> 'reason' = 'locked', 'locked even for a valid code');
select pg_temp.check((select count(*) from groomio_private.verify_attempts where branch_id = pg_temp.get('aku')::uuid) = 9, 'every attempt audited');
update groomio_private.branches set verify_locked_until = null where id = pg_temp.get('aku')::uuid;
set local role anon;
select pg_temp.as_anon();
select pg_temp.check(pg_temp.c('ticket', jsonb_build_object('id', pg_temp.get('g1id'), 'key', pg_temp.get('g1key'))) ->> 'code' is null, 'no code after arrival');
reset role;

-- 6. Expiry: expire policy releases the place and keeps the record; moveback moves once.
update groomio_private.queue_entries set arrival_deadline = now() - interval '1 second' where id = pg_temp.get('g2id')::uuid;
set local role anon;
select pg_temp.as_anon();
select pg_temp.put('t2', pg_temp.c('ticket', jsonb_build_object('id', pg_temp.get('g2id'), 'key', pg_temp.get('g2key')))::text);
select pg_temp.check(pg_temp.get('t2')::jsonb ->> 'status' = 'expired' and pg_temp.get('t2')::jsonb ->> 'code' is null, 'entry expired and code removed');
select pg_temp.check(jsonb_array_length(pg_temp.c('notifications', jsonb_build_object('tickets', jsonb_build_array(jsonb_build_object('id', pg_temp.get('g2id'), 'key', pg_temp.get('g2key')))))) = 2, 'join and expiry notifications');
select pg_temp.put('r2', pg_temp.c('rejoin', jsonb_build_object('id', pg_temp.get('g2id'), 'key', pg_temp.get('g2key')))::text);
select pg_temp.check(pg_temp.get('r2')::jsonb #>> '{ticket,token}' = 'UN003' and pg_temp.get('r2')::jsonb #>> '{ticket,status}' = 'not_arrived', 'rejoin creates a new entry');
select pg_temp.check(pg_temp.get('r2')::jsonb ->> 'key' <> pg_temp.get('g2key'), 'rejoin issues a new key');
reset role;
select pg_temp.check((select count(*) from groomio_private.queue_entries where status = 'expired') = 1, 'expired record kept');
select pg_temp.check(groomio_private.engine_verify(pg_temp.get('aku')::uuid, pg_temp.get('g2code'), null, 'Test') ->> 'ok' = 'false', 'expired code cannot confirm arrival');

set local role anon;
select pg_temp.as_anon();
select pg_temp.put('svcd', (select s ->> 'id' from jsonb_array_elements(public.groomio_salon('fade-lab-dehiwala') -> 'services') s where s ->> 'code' = 'beard'));
select pg_temp.put('m1', pg_temp.c('join', jsonb_build_object('branch', 'fade-lab-dehiwala', 'service', pg_temp.get('svcd')))::text);
reset role;
update groomio_private.queue_entries set arrival_deadline = now() - interval '1 second' where id = (pg_temp.get('m1')::jsonb #>> '{ticket,id}')::uuid;
select groomio_private.process_expiry();
select pg_temp.check((select status = 'not_arrived' and late_moves = 1 and arrival_deadline > now() + interval '19 minutes'
  from groomio_private.queue_entries where id = (pg_temp.get('m1')::jsonb #>> '{ticket,id}')::uuid), 'moveback gives one more window');
update groomio_private.queue_entries set arrival_deadline = now() - interval '1 second' where id = (pg_temp.get('m1')::jsonb #>> '{ticket,id}')::uuid;
select groomio_private.process_expiry();
select pg_temp.check((select status from groomio_private.queue_entries where id = (pg_temp.get('m1')::jsonb #>> '{ticket,id}')::uuid) = 'expired', 'second miss expires');

-- 7. Signed-in customer: one active queue, owner access without a key, price agreement.
set local role authenticated;
select pg_temp.as_user('c0ffee00-0000-4000-8000-000000000001');
select pg_temp.put('u1', pg_temp.c('join', jsonb_build_object('branch', 'royal-salon-akurana', 'service', pg_temp.get('svc'),
  'photo', jsonb_build_object('mime', 'image/jpeg', 'data', encode(convert_to(repeat('x', 300), 'UTF8'), 'base64'))))::text);
select pg_temp.put('u1id', pg_temp.get('u1')::jsonb #>> '{ticket,id}');
select pg_temp.check(pg_temp.get('u1')::jsonb #>> '{ticket,name}' = 'Amal Perera' and (pg_temp.get('u1')::jsonb #>> '{ticket,hasPhoto}')::boolean, 'profile name and photo used');
select pg_temp.fails($$select pg_temp.c('join', jsonb_build_object('branch', 'kumar-salon-akurana', 'service', (select s ->> 'id' from jsonb_array_elements(public.groomio_salon('kumar-salon-akurana') -> 'services') s limit 1)))$$, 'already_in_queue');
select pg_temp.check(pg_temp.c('state') #>> '{current,id}' = pg_temp.get('u1id'), 'state returns the active ticket');
select pg_temp.check(pg_temp.c('state') #>> '{profile,email}' = 'amal.ci@example.invalid', 'state returns own profile');
select pg_temp.check(pg_temp.c('style', jsonb_build_object('id', pg_temp.get('u1id'), 'style', 'taper-low-skin-fade')) #>> '{hairstyle,id}' = 'taper-low-skin-fade', 'style change before service');
select pg_temp.fails($$select pg_temp.c('review', jsonb_build_object('id', pg_temp.get('u1id'), 'rating', 5))$$, 'not_completed');
select pg_temp.fails($$select pg_temp.c('agree', jsonb_build_object('id', pg_temp.get('u1id')))$$, 'no_price_proposed');
reset role;

select pg_temp.put('rizwan', (select id::text from groomio_private.staff where name = 'Rizwan Careem'));
select pg_temp.put('imran', (select id::text from groomio_private.staff where name = 'Imran Hussain'));
select pg_temp.fails($$select groomio_private.engine_start(pg_temp.get('u1id')::uuid, pg_temp.get('rizwan')::uuid, 'Test')$$, 'not_arrived');
select groomio_private.engine_verify(pg_temp.get('aku')::uuid, groomio_private.arrival_code(pg_temp.get('u1id')::uuid,
  (select arrival_code_gen from groomio_private.queue_entries where id = pg_temp.get('u1id')::uuid)), null, 'Test');
select pg_temp.fails($$select groomio_private.engine_start(pg_temp.get('u1id')::uuid, pg_temp.get('imran')::uuid, 'Test')$$, 'barber_unavailable');
select groomio_private.engine_start(pg_temp.get('g1id')::uuid, pg_temp.get('rizwan')::uuid, 'Test');
select pg_temp.fails($$select groomio_private.engine_start(pg_temp.get('u1id')::uuid, pg_temp.get('rizwan')::uuid, 'Test')$$, 'barber_busy');
select groomio_private.engine_start(pg_temp.get('u1id')::uuid, (select id from groomio_private.staff where name = 'Fazil Rahman'), 'Test');
select groomio_private.engine_propose(pg_temp.get('u1id')::uuid, 1200, null, 'Fazil Rahman');

set local role authenticated;
select pg_temp.as_user('c0ffee00-0000-4000-8000-000000000001');
select pg_temp.fails($$select pg_temp.c('style', jsonb_build_object('id', pg_temp.get('u1id'), 'style', 'short-hair-buzz-cut'))$$, 'service_started');
select pg_temp.fails($$select pg_temp.c('leave', jsonb_build_object('id', pg_temp.get('u1id')))$$, 'service_started');
select pg_temp.check(pg_temp.c('ticket', jsonb_build_object('id', pg_temp.get('u1id'))) #>> '{price,proposed}' = '1200.00', 'proposed price visible');
select pg_temp.check(pg_temp.c('agree', jsonb_build_object('id', pg_temp.get('u1id'))) #>> '{price,agreed}' = '1200.00', 'customer agrees');
reset role;

select groomio_private.engine_complete(pg_temp.get('u1id')::uuid, 1000, 'cash', null, 'Fazil Rahman');
select groomio_private.engine_complete(pg_temp.get('u1id')::uuid, 1000, 'cash', null, 'Fazil Rahman');
select pg_temp.check((select payment_status = 'partial' and outstanding_amount = 200 and commission_amount = 30
  from groomio_private.queue_entries where id = pg_temp.get('u1id')::uuid), 'partial payment and commission recorded');
select pg_temp.check((select count(*) from groomio_private.sales where entry_id = pg_temp.get('u1id')::uuid) = 1
  and (select count(*) from groomio_private.commission_records where entry_id = pg_temp.get('u1id')::uuid) = 1, 'repeat completion adds nothing');
select pg_temp.fails($$select groomio_private.engine_start(pg_temp.get('u1id')::uuid, pg_temp.get('rizwan')::uuid, 'Test')$$, 'invalid_transition');
select pg_temp.fails($$select groomio_private.engine_complete(pg_temp.get('g1id')::uuid, 800, 'cash', null, 'Test')$$, 'price_not_agreed');

-- 8. Reviews, visits, profile and favourites stay with their owner.
set local role authenticated;
select pg_temp.as_user('c0ffee00-0000-4000-8000-000000000001');
select pg_temp.check(pg_temp.c('review', jsonb_build_object('id', pg_temp.get('u1id'), 'rating', 4, 'comment', 'Great fade')) #>> '{review,rating}' = '4', 'review saved');
select pg_temp.fails($$select pg_temp.c('review', jsonb_build_object('id', pg_temp.get('u1id'), 'rating', 5))$$, 'already_reviewed');
select pg_temp.check(jsonb_array_length(pg_temp.c('visits')) = 1 and pg_temp.c('visits') -> 0 ->> 'barber' = 'Fazil Rahman', 'visit history');
select pg_temp.check(pg_temp.c('profile') -> 'reviews' -> 0 ->> 'rating' = '4', 'profile lists own review');
select pg_temp.check(pg_temp.c('favourite', jsonb_build_object('style', 'taper-mid-taper-fade', 'on', true)) = '["taper-mid-taper-fade"]', 'favourite saved');
select pg_temp.check(pg_temp.c('state') -> 'favourites' = '["taper-mid-taper-fade"]', 'favourites in state');
select pg_temp.check((pg_temp.c('state') ->> 'unread')::int >= 3, 'own notifications counted');
select pg_temp.check(pg_temp.c('update_profile', jsonb_build_object('name', 'Amal P', 'phone', '+94 77 123 4567')) ->> 'name' = 'Amal P', 'profile updated');
select pg_temp.fails($$select pg_temp.c('update_profile', jsonb_build_object('name', 'Amal', 'phone', 'call me'))$$, 'invalid_phone');
reset role;
select pg_temp.check((select reviewer_name from groomio_private.reviews) = 'Amal P.', 'short reviewer name');

set local role authenticated;
select pg_temp.as_user('c0ffee00-0000-4000-8000-000000000002');
select pg_temp.check(pg_temp.c('visits') = '[]' and pg_temp.c('notifications') = '[]' and pg_temp.c('state') -> 'favourites' = '[]', 'other customer sees nothing');
select pg_temp.check(pg_temp.c('state') -> 'current' = 'null', 'no current ticket for other customer');
reset role;
set local role anon;
select pg_temp.as_anon();
select pg_temp.fails($$select pg_temp.c('favourite', jsonb_build_object('style', 'taper-mid-taper-fade'))$$, 'sign_in_required');
select pg_temp.check((select (s ->> 'rating')::numeric from jsonb_array_elements(public.groomio_salons()) s where s ->> 'slug' = 'royal-salon-akurana') = 4.0, 'salon rating from reviews');
select pg_temp.check(public.groomio_salon('royal-salon-akurana') -> 'reviewList' -> 0 ->> 'name' = 'Amal P.', 'public review shows short name');

-- 9. Leaving and walk-ins.
select pg_temp.put('rk', pg_temp.get('r2')::jsonb ->> 'key');
select pg_temp.check(pg_temp.c('leave', jsonb_build_object('id', pg_temp.get('r2')::jsonb #>> '{ticket,id}', 'key', pg_temp.get('rk'))) ->> 'status' = 'cancelled', 'guest leaves');
select pg_temp.check(pg_temp.c('leave', jsonb_build_object('id', pg_temp.get('r2')::jsonb #>> '{ticket,id}', 'key', pg_temp.get('rk'))) ->> 'status' = 'cancelled', 'leaving twice is harmless');
reset role;
select pg_temp.put('w', (select entry_id::text from groomio_private.engine_join(pg_temp.get('aku')::uuid, pg_temp.get('svc')::uuid, null, null, '', 'Walk-in guest', null, 'walkin', 'Reception')));
select pg_temp.check((select status = 'waiting' and arrival_deadline is null and arrival_code_hash is null and arrived_at is not null
  from groomio_private.queue_entries where id = pg_temp.get('w')::uuid), 'walk-in is present without a code');
select groomio_private.engine_absent(pg_temp.get('w')::uuid, 'Reception');
select groomio_private.engine_reinstate(pg_temp.get('w')::uuid, 'Reception');
select pg_temp.check((select status from groomio_private.queue_entries where id = pg_temp.get('w')::uuid) = 'waiting', 'walk-in reinstated');
select groomio_private.engine_cancel(pg_temp.get('g1id')::uuid, true, 'Test');
select pg_temp.check((select status = 'arrived' and started_at is null from groomio_private.queue_entries where id = pg_temp.get('g1id')::uuid), 'returned to queue');

-- 10. Appointments: open slots, request, cancel; staff-free booking is never confirmed.
set local role authenticated;
select pg_temp.as_user('c0ffee00-0000-4000-8000-000000000002');
select pg_temp.put('day', to_char((now() at time zone 'Asia/Colombo')::date + 2, 'YYYY-MM-DD'));
select pg_temp.check(jsonb_array_length(pg_temp.c('slots', jsonb_build_object('branch', 'royal-salon-kandy', 'date', pg_temp.get('day'),
  'service', (select s ->> 'id' from jsonb_array_elements(public.groomio_salon('royal-salon-kandy') -> 'services') s where s ->> 'code' = 'haircut')))) > 10, 'slots listed');
select pg_temp.put('ap', pg_temp.c('book', jsonb_build_object('branch', 'royal-salon-kandy', 'date', pg_temp.get('day'), 'time', '10:00',
  'service', (select s ->> 'id' from jsonb_array_elements(public.groomio_salon('royal-salon-kandy') -> 'services') s where s ->> 'code' = 'haircut')))::text);
select pg_temp.check(pg_temp.get('ap')::jsonb -> 0 ->> 'status' = 'requested', 'appointment requested, not confirmed');
select pg_temp.fails($$select pg_temp.c('book', jsonb_build_object('branch', 'royal-salon-kandy', 'date', pg_temp.get('day'), 'time', '10:10',
  'service', (select s ->> 'id' from jsonb_array_elements(public.groomio_salon('royal-salon-kandy') -> 'services') s where s ->> 'code' = 'haircut')))$$, 'slot_unavailable');
select pg_temp.check(pg_temp.c('cancel_appointment', jsonb_build_object('id', pg_temp.get('ap')::jsonb -> 0 ->> 'id')) -> 0 ->> 'status' = 'cancelled', 'appointment cancelled');
reset role;
set local role anon;
select pg_temp.as_anon();
select pg_temp.fails($$select pg_temp.c('book', '{}')$$, 'sign_in_required');
select pg_temp.fails($$select pg_temp.c('nonsense')$$, 'invalid_request');
reset role;

rollback;
select 'groomio_customer.sql: all checks passed' as result;
