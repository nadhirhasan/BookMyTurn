-- Salon registration tests: an owner signs up and registers their salon from the Business app;
-- it goes live for customers at once. Runs after migrations and seeds. Rolled back.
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
-- A valid registration; tests change one part at a time.
create function pg_temp.reg(patch jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object(
    'owner', jsonb_build_object('name', 'Nadeesha Perera', 'phone', '+94 77 123 4567'),
    'salon', jsonb_build_object('name', 'Shine Studio', 'branch', 'Colombo 05', 'phone', '+94 11 250 1234', 'address', '22 Havelock Road, Colombo 05',
      'mapUrl', 'https://maps.google.com/?q=Shine', 'opensAt', '08:30', 'closesAt', '19:30', 'description', 'Modern cuts and colour.'),
    'services', jsonb_build_array(
      jsonb_build_object('code', 'haircut', 'name', 'Haircut', 'icon', 'scissors', 'minutes', 25, 'price', 900, 'enabled', true, 'hair', true),
      jsonb_build_object('code', 'beard', 'name', 'Beard trimming', 'icon', 'scissors', 'minutes', 15, 'price', 500, 'enabled', false),
      jsonb_build_object('name', 'Keratin treatment', 'icon', 'spark', 'minutes', 90, 'price', 6500, 'enabled', true)),
    'staff', jsonb_build_array(
      jsonb_build_object('name', 'Kavindu Silva', 'role', 'barber', 'email', 'Kavindu@Example.invalid', 'specialty', 'Fades'),
      jsonb_build_object('name', 'Sachini Fernando', 'role', 'receptionist', 'email', '')),
    'branches', jsonb_build_array(jsonb_build_object('name', 'Nugegoda', 'address', '8 High Level Road, Nugegoda', 'phone', '+94 11 280 9876', 'opensAt', '09:00', 'closesAt', '20:00'))
  ) || patch $$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('7e60000a-0000-4000-8000-000000000001', 'nadeesha@example.invalid', now(), '{"name":"Nadeesha"}'),
  ('7e60000a-0000-4000-8000-000000000002', 'kavindu@example.invalid', now(), '{}');

-- Signed-out callers cannot register.
set local role anon;
select pg_temp.as_anon();
select pg_temp.fails($$select public.groomio_register(pg_temp.reg())$$, 'permission denied');
reset role;

set local role authenticated;
select pg_temp.as_user('7e60000a-0000-4000-8000-000000000001');
select pg_temp.check(public.groomio_staff('me') = '{"staff": false}', 'not an owner before registering');

-- Validation.
select pg_temp.fails($$select public.groomio_register(pg_temp.reg('{"owner":{"name":"N","phone":"+94 77 123 4567"}}'))$$, 'invalid_owner_name');
select pg_temp.fails($$select public.groomio_register(pg_temp.reg('{"owner":{"name":"Nadeesha","phone":"call me"}}'))$$, 'invalid_phone');
select pg_temp.fails($$select public.groomio_register(pg_temp.reg(jsonb_build_object('salon', (pg_temp.reg() -> 'salon') || '{"mapUrl":"javascript:alert(1)"}')))$$, 'invalid_map');
select pg_temp.fails($$select public.groomio_register(pg_temp.reg(jsonb_build_object('salon', (pg_temp.reg() -> 'salon') || '{"opensAt":"20:00","closesAt":"09:00"}')))$$, 'invalid_hours');
select pg_temp.fails($$select public.groomio_register(pg_temp.reg('{"services":[{"name":"Haircut","price":900,"enabled":false}]}'))$$, 'no_service');
select pg_temp.fails($$select public.groomio_register(pg_temp.reg('{"services":[{"name":"Haircut","price":900,"enabled":true},{"name":"haircut ","price":800,"enabled":true}]}'))$$, 'service_exists');
select pg_temp.fails($$select public.groomio_register(pg_temp.reg('{"staff":[{"name":"Sachini Fernando","role":"receptionist"}]}'))$$, 'no_barber');
select pg_temp.fails($$select public.groomio_register(pg_temp.reg('{"staff":[{"name":"A Barber","role":"barber","email":"x@example.invalid"},{"name":"B Barber","role":"barber","email":"X@example.invalid"}]}'))$$, 'duplicate_email');
select pg_temp.fails($$select public.groomio_register(pg_temp.reg('{"staff":[{"name":"Boss","role":"owner"},{"name":"A Barber","role":"barber"}]}'))$$, 'invalid_request');
reset role;
select pg_temp.check(not exists (select 1 from groomio_private.businesses where name = 'Shine Studio'), 'failed registrations leave nothing behind');

-- A valid registration creates everything at once and goes live.
set local role authenticated;
select pg_temp.as_user('7e60000a-0000-4000-8000-000000000001');
select pg_temp.put('me', public.groomio_register(pg_temp.reg())::text);
select pg_temp.check(pg_temp.get('me')::jsonb @> '{"staff":true,"role":"owner","name":"Nadeesha Perera","business":{"name":"Shine Studio","status":"active"}}', 'owner of the new business');
select pg_temp.check(public.groomio_staff('me') ->> 'role' = 'owner', 'signed in as owner afterwards');
select pg_temp.check(jsonb_array_length(public.groomio_staff('board') -> 'branches') = 2, 'two salons');
select pg_temp.check(public.groomio_staff('board') -> 'branches' @> '[{"name":"Colombo 05 Branch","slug":"shine-studio-colombo-05","status":"active","opensAt":"08:30","closesAt":"19:30"},{"name":"Nugegoda Branch","status":"active"}]', 'branches active with their hours');
select pg_temp.check(jsonb_array_length(public.groomio_staff('board') -> 'barbers') = 1, 'the barber is at the first salon');
select pg_temp.check(public.groomio_staff('staff_list') @> '[{"name":"Kavindu Silva","role":"barber","email":"kavindu@example.invalid","linked":false},{"name":"Sachini Fernando","role":"receptionist","email":null}]', 'staff invited by email');
select pg_temp.check(jsonb_array_length(public.groomio_staff('services')) = 3, 'three services');
select pg_temp.check((select count(*) from jsonb_array_elements(public.groomio_staff('services')) v, jsonb_each(v -> 'branches') p
  where (p.value ->> 'enabled')::boolean) = 4, 'enabled services offered at both salons');
reset role;
select pg_temp.check((select owner_user_id from groomio_private.businesses where name = 'Shine Studio') = '7e60000a-0000-4000-8000-000000000001', 'business owned by the caller');

-- Customers see the new salons straight away, with only the switched-on services.
set local role anon;
select pg_temp.as_anon();
select pg_temp.check(jsonb_array_length(public.groomio_salons()) = 13, 'both new salons listed');
select pg_temp.check(public.groomio_salon('shine-studio-colombo-05') ->> 'name' = 'Shine Studio — Colombo 05', 'salon name format');
select pg_temp.check(jsonb_array_length(public.groomio_salon('shine-studio-colombo-05') -> 'services') = 2, 'disabled service hidden');
reset role;

-- The invited barber links by creating an account with that email.
set local role authenticated;
select pg_temp.as_user('7e60000a-0000-4000-8000-000000000002');
select pg_temp.check(public.groomio_staff('me') #>> '{branch,name}' = 'Colombo 05 Branch', 'invited barber linked to the first salon');
select pg_temp.check(public.groomio_staff('me') ->> 'role' = 'barber', 'as a barber');
reset role;

-- The same slug is never reused.
set local role authenticated;
select pg_temp.as_user('7e60000a-0000-4000-8000-000000000001');
select pg_temp.check(public.groomio_register(pg_temp.reg('{"staff":[{"name":"Other Barber","role":"barber"}],"branches":[]}')) ->> 'role' = 'owner', 'a second business is allowed');
reset role;
select pg_temp.check(exists (select 1 from groomio_private.branches where slug = 'shine-studio-colombo-05-2'), 'second salon gets a numbered slug');

rollback;
