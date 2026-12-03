-- Groomio v2 Business app API tests: staff linking, role permissions, branch isolation, the
-- barber service flow and owner setup. Runs after migrations and seeds as the database
-- administrator, switching into the real anon/authenticated roles. Rolled back.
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
create function pg_temp.as_user(id text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated')::text, true) $$;
create function pg_temp.as_anon() returns void language sql as $$
  select set_config('request.jwt.claims', '{"role":"anon"}', true) $$;
create function pg_temp.s(action text, data jsonb default '{}') returns jsonb language sql as $$
  select public.groomio_staff(action, data) $$;
create function pg_temp.c(action text, data jsonb default '{}') returns jsonb language sql as $$
  select public.groomio_customer(action, data) $$;
-- Entry id of a token in a branch, read as the administrator.
create function pg_temp.entry(slug text, tok text) returns text language sql security definer as $$
  select e.id::text from groomio_private.queue_entries e join groomio_private.branches b on b.id = e.branch_id
  where b.slug = $1 and e.token = $2 and e.service_day = groomio_private.branch_day(b.id) $$;
create function pg_temp.code(entry text) returns text language sql security definer as $$
  select groomio_private.arrival_code(e.id, e.arrival_code_gen) from groomio_private.queue_entries e where e.id = entry::uuid $$;
create function pg_temp.branch(slug text) returns text language sql security definer as $$
  select id::text from groomio_private.branches where branches.slug = $1 $$;
create function pg_temp.staff(name text) returns text language sql security definer as $$
  select id::text from groomio_private.staff where staff.name = $1 and active $$;

-- Fixtures: Royal Salon staff accounts (confirmed emails), an unconfirmed look-alike, an outsider.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('5a1f0000-0000-4000-8000-000000000001', 'owner@royalsalon.example', now(), '{"name":"Farhan"}'),
  ('5a1f0000-0000-4000-8000-000000000002', 'Mohamed.Akurana@royalsalon.example', now(), '{}'),
  ('5a1f0000-0000-4000-8000-000000000003', 'fathima.akurana@royalsalon.example', now(), '{}'),
  ('5a1f0000-0000-4000-8000-000000000004', 'rizwan.akurana@royalsalon.example', now(), '{}'),
  ('5a1f0000-0000-4000-8000-000000000005', 'fazil.akurana@royalsalon.example', now(), '{}'),
  ('5a1f0000-0000-4000-8000-000000000006', 'imran.akurana@royalsalon.example', null, '{}'),
  ('5a1f0000-0000-4000-8000-000000000007', 'nimal.kandy@royalsalon.example', now(), '{}'),
  ('5a1f0000-0000-4000-8000-000000000008', 'someone@example.invalid', now(), '{"role":"owner"}');
update groomio_private.branches set opens_at = '00:00', closes_at = '23:59:59' where slug like 'royal-salon-%';
select pg_temp.put('aku', pg_temp.branch('royal-salon-akurana'));
select pg_temp.put('kandy', pg_temp.branch('royal-salon-kandy'));
select pg_temp.put('rizwan', pg_temp.staff('Rizwan Careem'));
select pg_temp.put('fazil', pg_temp.staff('Fazil Rahman'));
select pg_temp.put('nimal', pg_temp.staff('Nimal Perera'));
select pg_temp.put('svc', (select s ->> 'id' from jsonb_array_elements(public.groomio_salon('royal-salon-akurana') -> 'services') s where s ->> 'code' = 'haircut'));

-- 1. Signed-out callers cannot reach the staff API.
set local role anon;
select pg_temp.as_anon();
select pg_temp.fails($$select public.groomio_staff('me', '{}')$$, 'permission denied');
reset role;

set local role authenticated;
-- 2. Accounts link only through a confirmed email the owner added; metadata grants nothing.
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000008');
select pg_temp.check(pg_temp.s('me') = '{"staff": false}', 'outsider is not staff');
select pg_temp.fails($$select pg_temp.s('board')$$, 'not_staff');
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000006');
select pg_temp.check(pg_temp.s('me') = '{"staff": false}', 'unconfirmed email does not link');

select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000001');
select pg_temp.check(pg_temp.s('me') ->> 'role' = 'owner', 'owner linked');
select pg_temp.check(pg_temp.s('me') #>> '{business,name}' = 'Royal Salon', 'owner business');
reset role;
select pg_temp.check((select owner_user_id from groomio_private.businesses where name = 'Royal Salon' and is_demo) = '5a1f0000-0000-4000-8000-000000000001', 'business owner set');
set local role authenticated;
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000002');
select pg_temp.check(pg_temp.s('me') ->> 'role' = 'manager', 'manager linked, email case ignored');
select pg_temp.check(pg_temp.s('me') #>> '{branch,name}' = 'Akurana Branch', 'manager branch');
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000003');
select pg_temp.check(pg_temp.s('me') ->> 'role' = 'receptionist', 'receptionist linked');
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000004');
select pg_temp.check(pg_temp.s('me') ->> 'role' = 'barber', 'barber linked');
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000005');
select pg_temp.check(pg_temp.s('me') ->> 'name' = 'Fazil Rahman', 'second barber linked');
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000007');
select pg_temp.check(pg_temp.s('me') #>> '{branch,name}' = 'Kandy Branch', 'Kandy barber linked');

-- 3. Branch scope: the owner sees every branch, staff only their own.
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000001');
select pg_temp.check(jsonb_array_length(pg_temp.s('board') -> 'branches') = 4, 'owner sees four branches');
select pg_temp.check(jsonb_array_length(pg_temp.s('board', jsonb_build_object('branch', pg_temp.get('kandy'))) -> 'branches') = 1, 'owner can pick one branch');
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000002');
select pg_temp.check(jsonb_array_length(pg_temp.s('board', jsonb_build_object('branch', pg_temp.get('kandy'))) -> 'branches') = 1, 'manager board stays on own branch');
select pg_temp.check(pg_temp.s('board', jsonb_build_object('branch', pg_temp.get('kandy'))) #>> '{branches,0,name}' = 'Akurana Branch', 'manager cannot switch branch');
select pg_temp.check(jsonb_array_length(pg_temp.s('board') -> 'barbers') = 3, 'manager sees the three Akurana barbers');
select pg_temp.fails($$select pg_temp.s('walkin', jsonb_build_object('branch', pg_temp.get('kandy'), 'service', pg_temp.get('svc')))$$, 'not_found');

-- 4. Walk-ins and a remote customer.
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000003');
select pg_temp.put('w1', pg_temp.s('walkin', jsonb_build_object('branch', pg_temp.get('aku'), 'service', pg_temp.get('svc'), 'barber', 'any', 'name', '')) ->> 'id');
select pg_temp.check(pg_temp.s('board') -> 'entries' @> jsonb_build_array(jsonb_build_object('id', pg_temp.get('w1'), 'name', 'Walk-in guest', 'status', 'waiting', 'arrived', true, 'type', 'walkin')), 'anonymous walk-in waiting and present');
select pg_temp.fails($$select pg_temp.s('walkin', jsonb_build_object('branch', pg_temp.get('aku'), 'service', gen_random_uuid()))$$, 'service_unavailable');
select pg_temp.as_anon();
select pg_temp.put('g1', pg_temp.c('join', jsonb_build_object('branch', 'royal-salon-akurana', 'service', pg_temp.get('svc'),
  'barber', 'any', 'style', 'taper-mid-taper-fade', 'notes', 'Short sides', 'name', 'Kasun')) :: text);
select pg_temp.put('r1', pg_temp.get('g1')::jsonb #>> '{ticket,id}');
select pg_temp.put('r1key', pg_temp.get('g1')::jsonb ->> 'key');

-- 5. Arrival verification: wrong codes count down, then lock the branch for 5 minutes.
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000003');
select pg_temp.check(pg_temp.s('board') -> 'entries' @> jsonb_build_array(jsonb_build_object('id', pg_temp.get('r1'), 'status', 'not_arrived', 'arrived', false)), 'remote entry not arrived');
select pg_temp.check(pg_temp.s('verify', jsonb_build_object('branch', pg_temp.get('aku'), 'code', '12')) ->> 'reason' = 'format', 'code format checked');
select pg_temp.put('right', pg_temp.code(pg_temp.get('r1')));
select pg_temp.put('wrong', lpad(((pg_temp.get('right')::integer + 1) % 1000000)::text, 6, '0'));
select pg_temp.check(pg_temp.s('verify', jsonb_build_object('branch', pg_temp.get('aku'), 'code', pg_temp.get('wrong'))) = '{"ok": false, "left": 4, "reason": "mismatch"}', 'first wrong code');
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000004');
select pg_temp.check(pg_temp.s('verify', jsonb_build_object('branch', pg_temp.get('aku'), 'code', pg_temp.get('wrong'))) ->> 'left' = '3', 'counter is per branch, not per user');
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000007');
select pg_temp.fails($$select pg_temp.s('verify', jsonb_build_object('branch', pg_temp.get('aku'), 'code', pg_temp.get('right')))$$, 'not_found');
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000003');
select pg_temp.s('verify', jsonb_build_object('branch', pg_temp.get('aku'), 'code', pg_temp.get('wrong')));
select pg_temp.s('verify', jsonb_build_object('branch', pg_temp.get('aku'), 'code', pg_temp.get('wrong')));
select pg_temp.check(pg_temp.s('verify', jsonb_build_object('branch', pg_temp.get('aku'), 'code', pg_temp.get('wrong'))) ->> 'reason' = 'locked_now', 'fifth wrong code locks');
select pg_temp.check(pg_temp.s('verify', jsonb_build_object('branch', pg_temp.get('aku'), 'code', pg_temp.get('right'))) ->> 'reason' = 'locked', 'right code refused while locked');
select pg_temp.check((pg_temp.s('board') #>> '{branches,0,verifyLockedMinutes}')::integer between 1 and 5, 'board shows the lock');
reset role;
update groomio_private.branches set verify_locked_until = now() - interval '1 second' where id = pg_temp.get('aku')::uuid;
select pg_temp.check((select count(*) from groomio_private.verify_attempts where branch_id = pg_temp.get('aku')::uuid) = 6, 'every failed attempt audited');
set local role authenticated;
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000003');
select pg_temp.check(pg_temp.s('verify', jsonb_build_object('branch', pg_temp.get('aku'), 'code', pg_temp.get('right'), 'entry', pg_temp.get('r1'))) ->> 'ok' = 'true', 'right code verifies');
select pg_temp.check(pg_temp.s('board') -> 'entries' @> jsonb_build_array(jsonb_build_object('id', pg_temp.get('r1'), 'status', 'arrived', 'arrived', true)), 'remote customer arrived');
select pg_temp.check(pg_temp.s('verify', jsonb_build_object('branch', pg_temp.get('aku'), 'code', pg_temp.get('right'))) ->> 'reason' = 'mismatch', 'code cannot be reused');

-- 6. Assignment and role limits.
select pg_temp.check(pg_temp.s('assign', jsonb_build_object('entry', pg_temp.get('r1'), 'barber', pg_temp.get('rizwan'))) #>> '{barber,name}' = 'Rizwan Careem', 'receptionist assigns');
select pg_temp.fails($$select pg_temp.s('assign', jsonb_build_object('entry', pg_temp.get('w1'), 'barber', pg_temp.get('nimal')))$$, 'barber_unavailable');
select pg_temp.fails($$select pg_temp.s('save_staff', jsonb_build_object('name', 'New Person', 'role', 'barber', 'branch', pg_temp.get('aku')))$$, 'not_allowed');
select pg_temp.fails($$select pg_temp.s('dashboard')$$, 'not_allowed');
select pg_temp.fails($$select pg_temp.s('set_status', jsonb_build_object('barber', pg_temp.get('rizwan'), 'status', 'break'))$$, 'not_allowed');
select pg_temp.fails($$select pg_temp.s('start', jsonb_build_object('entry', pg_temp.get('r1')))$$, 'not_allowed');

-- 7. Barber service: start, price, customer agreement, completion.
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000005');
select pg_temp.fails($$select pg_temp.s('start', jsonb_build_object('entry', pg_temp.get('r1')))$$, 'not_your_customer');
select pg_temp.fails($$select pg_temp.s('cancel', jsonb_build_object('entry', pg_temp.get('w1')))$$, 'not_allowed');
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000004');
select pg_temp.check(pg_temp.s('start', jsonb_build_object('entry', pg_temp.get('r1'))) ->> 'status' = 'in_service', 'assigned barber starts');
select pg_temp.fails($$select pg_temp.s('start', jsonb_build_object('entry', pg_temp.get('w1')))$$, 'barber_busy');
select pg_temp.fails($$select pg_temp.s('set_status', jsonb_build_object('status', 'break'))$$, 'barber_busy');
select pg_temp.fails($$select pg_temp.s('complete', jsonb_build_object('entry', pg_temp.get('r1'), 'collected', 1500))$$, 'price_not_agreed');
select pg_temp.fails($$select pg_temp.s('propose', jsonb_build_object('entry', pg_temp.get('r1'), 'amount', 'abc'))$$, 'invalid_amount');
select pg_temp.fails($$select pg_temp.s('propose', jsonb_build_object('entry', pg_temp.get('r1'), 'amount', 0))$$, 'invalid_amount');
select pg_temp.check(pg_temp.s('propose', jsonb_build_object('entry', pg_temp.get('r1'), 'amount', 1450)) #>> '{price,status}' = 'proposed', 'price proposed');
reset role;
select pg_temp.as_anon();
select pg_temp.check((pg_temp.c('agree', jsonb_build_object('id', pg_temp.get('r1'), 'key', pg_temp.get('r1key'))) #>> '{price,agreed}')::numeric = 1450, 'customer agrees with their key');
set local role authenticated;
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000004');
select pg_temp.fails($$select pg_temp.s('propose', jsonb_build_object('entry', pg_temp.get('r1'), 'amount', 1650))$$, 'reason_required');
select pg_temp.check((pg_temp.s('propose', jsonb_build_object('entry', pg_temp.get('r1'), 'amount', 1650, 'note', 'Added beard design', 'inPerson', true)) #>> '{price,agreed}')::numeric = 1650, 'revised price agreed in person');
select pg_temp.check(pg_temp.s('board') -> 'entries' @> jsonb_build_array(jsonb_build_object('id', pg_temp.get('r1'), 'priceLog', jsonb_build_array(jsonb_build_object('note', 'Added beard design')))), 'price change recorded with reason');
select pg_temp.check(pg_temp.s('complete', jsonb_build_object('entry', pg_temp.get('r1'), 'collected', 1500, 'method', 'cash', 'notes', 'Paid 1500')) #>> '{price,payment}' = 'partial', 'completed with partial payment');
select pg_temp.check((pg_temp.s('complete', jsonb_build_object('entry', pg_temp.get('r1'), 'collected', 1650, 'method', 'cash')) #>> '{price,collected}')::numeric = 1500, 'repeat completion changes nothing');
reset role;
select pg_temp.check((select count(*) from groomio_private.sales where entry_id = pg_temp.get('r1')::uuid) = 1, 'one sale');
select pg_temp.check((select amount from groomio_private.commission_records where entry_id = pg_temp.get('r1')::uuid) = 30, 'one 30 LKR commission');
select pg_temp.check((select outstanding_amount from groomio_private.sales where entry_id = pg_temp.get('r1')::uuid) = 150, 'outstanding amount kept');
set local role authenticated;

-- 8. Availability and returning a customer to the queue.
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000004');
select pg_temp.check(pg_temp.s('set_status', jsonb_build_object('status', 'break')) ->> 'status' = 'break', 'barber takes a break');
select pg_temp.fails($$select pg_temp.s('start', jsonb_build_object('entry', pg_temp.get('w1')))$$, 'barber_unavailable');
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000002');
select pg_temp.check(pg_temp.s('set_status', jsonb_build_object('barber', pg_temp.get('rizwan'), 'status', 'available')) ->> 'status' = 'available', 'manager sets availability');
select pg_temp.fails($$select pg_temp.s('set_status', jsonb_build_object('barber', pg_temp.get('nimal'), 'status', 'off'))$$, 'not_allowed');
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000004');
select pg_temp.s('start', jsonb_build_object('entry', pg_temp.get('w1')));
select pg_temp.check(pg_temp.s('cancel_service', jsonb_build_object('entry', pg_temp.get('w1'), 'requeue', true)) ->> 'status' = 'waiting', 'returned to queue');
select pg_temp.check(pg_temp.s('absent', jsonb_build_object('entry', pg_temp.get('w1'))) ->> 'status' = 'absent', 'barber marks absent');
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000003');
select pg_temp.check(pg_temp.s('reinstate', jsonb_build_object('entry', pg_temp.get('w1'))) ->> 'status' = 'waiting', 'receptionist reinstates a walk-in');
select pg_temp.check(pg_temp.s('cancel', jsonb_build_object('entry', pg_temp.get('w1'))) ->> 'status' = 'cancelled', 'receptionist cancels');
select pg_temp.fails($$select pg_temp.s('resend', jsonb_build_object('entry', pg_temp.get('w1')))$$, 'invalid_transition');

-- 9. Dashboards.
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000002');
select pg_temp.check(pg_temp.s('dashboard') #>> '{branches,0,completed}' = '1', 'manager overview counts the completed service');
select pg_temp.check((pg_temp.s('dashboard') #>> '{branches,0,salesToday}')::numeric = 1500, 'sales use the amount collected');
select pg_temp.check(jsonb_array_length(pg_temp.s('dashboard') -> 'week') = 7, 'seven-day sales series');
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000001');
select pg_temp.check(jsonb_array_length(pg_temp.s('dashboard') -> 'branches') = 4, 'owner dashboard covers every branch');

-- 10. Owner setup: staff, transfers, branches and services.
select pg_temp.put('st', pg_temp.s('save_staff', jsonb_build_object('name', 'Lahiru Silva', 'role', 'barber', 'status', 'available',
  'specialty', 'Fades', 'branch', pg_temp.get('aku'), 'email', 'Lahiru@Example.invalid'))::text);
select pg_temp.check(pg_temp.get('st')::jsonb @> '[{"name":"Lahiru Silva","email":"lahiru@example.invalid","linked":false}]', 'staff invited by email');
select pg_temp.fails($$select pg_temp.s('save_staff', jsonb_build_object('name', 'Again', 'role', 'barber', 'branch', pg_temp.get('aku'), 'email', 'lahiru@example.invalid'))$$, 'duplicate key');
select pg_temp.fails($$select pg_temp.s('save_staff', jsonb_build_object('name', 'Boss', 'role', 'owner', 'branch', pg_temp.get('aku')))$$, 'invalid_request');
select pg_temp.put('w2', pg_temp.s('walkin', jsonb_build_object('branch', pg_temp.get('aku'), 'service', pg_temp.get('svc'), 'barber', pg_temp.get('fazil'), 'name', 'Ravi')) ->> 'id');
select pg_temp.check(pg_temp.s('transfer', jsonb_build_object('id', pg_temp.get('fazil'), 'branch', pg_temp.get('kandy'))) @> jsonb_build_array(jsonb_build_object('name', 'Fazil Rahman', 'branchId', pg_temp.get('kandy'))), 'barber transferred');
select pg_temp.check(pg_temp.s('board') -> 'entries' @> jsonb_build_array(jsonb_build_object('id', pg_temp.get('w2'), 'barber', null)), 'waiting assignment returns to any barber');
reset role;
select pg_temp.check((select branch_id from groomio_private.sales where entry_id = pg_temp.get('r1')::uuid) = pg_temp.get('aku')::uuid, 'history keeps its branch');
set local role authenticated;
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000004');
select pg_temp.s('start', jsonb_build_object('entry', pg_temp.get('w2')));
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000001');
select pg_temp.fails($$select pg_temp.s('transfer', jsonb_build_object('id', pg_temp.get('rizwan'), 'branch', pg_temp.get('kandy')))$$, 'barber_busy');
select pg_temp.fails($$select pg_temp.s('update_branch', jsonb_build_object('branch', pg_temp.get('aku'), 'address', '12 Main Street', 'phone', 'call me', 'opensAt', '09:00', 'closesAt', '20:00', 'window', 20, 'latePolicy', 'expire'))$$, 'invalid_phone');
select pg_temp.fails($$select pg_temp.s('update_branch', jsonb_build_object('branch', pg_temp.get('aku'), 'address', '12 Main Street', 'phone', '+94 81 237 4410', 'opensAt', '20:00', 'closesAt', '09:00', 'window', 20, 'latePolicy', 'expire'))$$, 'invalid_hours');
select pg_temp.check(pg_temp.s('update_branch', jsonb_build_object('branch', pg_temp.get('aku'), 'address', '14 Main Street, Akurana', 'phone', '+94 81 237 4410',
  'opensAt', '08:30', 'closesAt', '21:00', 'window', 25, 'accepting', true, 'latePolicy', 'moveback')) @> '{"window":25,"latePolicy":"moveback","opensAt":"08:30"}', 'branch updated');
select pg_temp.fails($$select pg_temp.s('add_branch', jsonb_build_object('name', 'Katugastota North', 'address', '5 Lake Road, Katugastota', 'phone', '+94 81 222 3333'))$$, 'invalid_location');
select pg_temp.put('nb', pg_temp.s('add_branch', jsonb_build_object('name', 'Katugastota North', 'address', '5 Lake Road, Katugastota', 'phone', '+94 81 222 3333', 'latitude', 7.3271, 'longitude', 80.6229))::text);
select pg_temp.check(pg_temp.get('nb')::jsonb @> '{"latitude":7.327100,"longitude":80.622900}', 'new branch pinned');
select pg_temp.check(pg_temp.s('update_branch', jsonb_build_object('branch', pg_temp.get('aku'), 'address', '14 Main Street, Akurana', 'phone', '+94 81 237 4410',
  'opensAt', '08:30', 'closesAt', '21:00', 'window', 25, 'accepting', true, 'latePolicy', 'moveback', 'latitude', 7.37, 'longitude', 80.62)) @> '{"latitude":7.370000}', 'pin moved');
select pg_temp.check(pg_temp.get('nb')::jsonb @> '{"status":"active","name":"Katugastota North Branch","slug":"royal-salon-katugastota-north"}', 'new branch is live at once');
select pg_temp.check(jsonb_array_length(public.groomio_salons()) = 12, 'new branch listed for customers');
select pg_temp.put('sv', pg_temp.s('save_service', jsonb_build_object('name', 'Hot towel shave', 'minutes', 20, 'price', 700))::text);
select pg_temp.check((select count(*) from jsonb_object_keys((select s -> 'branches' from jsonb_array_elements(pg_temp.get('sv')::jsonb) s
  where s ->> 'name' = 'Hot towel shave'))) = 5, 'new service added to every branch');
select pg_temp.fails($$select pg_temp.s('save_service', jsonb_build_object('name', 'Hot towel shave', 'minutes', 20, 'price', 700))$$, 'service_exists');
select pg_temp.s('set_price', jsonb_build_object('branch', pg_temp.get('aku'), 'service', pg_temp.get('svc'), 'price', 1100));
select pg_temp.check((select s #>> array['branches', pg_temp.get('aku'), 'enabled'] from jsonb_array_elements(pg_temp.s('toggle_service', jsonb_build_object('branch', pg_temp.get('aku'), 'service', pg_temp.get('svc')))) s where s ->> 'id' = pg_temp.get('svc')) = 'false', 'service disabled at one branch');
reset role;
select pg_temp.check((select starting_price from groomio_private.service_price_history where service_id = pg_temp.get('svc')::uuid and branch_id = pg_temp.get('aku')::uuid order by id desc limit 1) = 1100, 'price history recorded');
select pg_temp.check((select starting_price from groomio_private.queue_entries where id = pg_temp.get('r1')::uuid) <> 1100, 'earlier visits keep their starting price');

-- 11. Another business's owner cannot see or touch Royal Salon.
insert into auth.users (id, email, email_confirmed_at) values ('5a1f0000-0000-4000-8000-000000000009', 'kumar@example.invalid', now());
insert into groomio_private.staff (business_id, name, role, email)
select id, 'Kumar Owner', 'owner', 'kumar@example.invalid' from groomio_private.businesses where is_demo and name = 'Kumar Salon';
set local role authenticated;
select pg_temp.as_user('5a1f0000-0000-4000-8000-000000000009');
select pg_temp.check(pg_temp.s('me') #>> '{business,name}' = 'Kumar Salon', 'other owner linked');
select pg_temp.check(not (pg_temp.s('board') -> 'entries' @> jsonb_build_array(jsonb_build_object('id', pg_temp.get('w2')))), 'other business queue hidden');
select pg_temp.fails($$select pg_temp.s('cancel', jsonb_build_object('entry', pg_temp.get('w2')))$$, 'not_found');
select pg_temp.fails($$select pg_temp.s('transfer', jsonb_build_object('id', pg_temp.get('rizwan'), 'branch', pg_temp.get('kandy')))$$, 'not_found');
select pg_temp.fails($$select pg_temp.s('set_price', jsonb_build_object('branch', pg_temp.get('aku'), 'service', pg_temp.get('svc'), 'price', 1))$$, 'not_found');
reset role;

rollback;
