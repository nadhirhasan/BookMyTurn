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
-- A valid sign-up; tests change one part at a time.
create function pg_temp.reg(patch jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('name', 'Nadeesha Perera', 'phone', '+94 77 123 4567', 'business', 'Shine Studio') || patch $$;
create function pg_temp.s(action text, data jsonb default '{}') returns jsonb language sql as $$ select public.groomio_staff(action, data) $$;
create function pg_temp.branch(patch jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('name', 'Colombo 05', 'address', '22 Havelock Road, Colombo 05', 'phone', '+94 11 250 1234',
    'opensAt', '08:30', 'closesAt', '19:30', 'latitude', 6.8935, 'longitude', 79.8572) || patch $$;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('7e60000a-0000-4000-8000-000000000001', 'nadeesha@example.invalid', now(), '{"name":"Nadeesha"}'),
  ('7e60000a-0000-4000-8000-000000000002', 'kavindu@example.invalid', now(), '{}'),
  ('7e60000a-0000-4000-8000-000000000003', 'ruwan@example.invalid', now(), '{}');

-- Signed-out callers cannot sign up a business.
set local role anon;
select pg_temp.as_anon();
select pg_temp.fails($$select public.groomio_register(pg_temp.reg())$$, 'permission denied');
reset role;

set local role authenticated;
select pg_temp.as_user('7e60000a-0000-4000-8000-000000000001');
select pg_temp.check(public.groomio_staff('me') = '{"staff": false}', 'not an owner before signing up');
select pg_temp.fails($$select public.groomio_register(pg_temp.reg('{"name":"N"}'))$$, 'invalid_owner_name');
select pg_temp.fails($$select public.groomio_register(pg_temp.reg('{"phone":"call me"}'))$$, 'invalid_phone');
select pg_temp.fails($$select public.groomio_register(pg_temp.reg('{"phone":"1234567"}'))$$, 'invalid_phone');
select pg_temp.fails($$select public.groomio_register(pg_temp.reg('{"business":" "}'))$$, 'invalid_salon_name');
reset role;
select pg_temp.check(not exists (select 1 from groomio_private.businesses where name = 'Shine Studio'), 'failed sign-ups leave nothing behind');

-- Signing up creates only the business and the owner: no salons, services or staff yet.
set local role authenticated;
select pg_temp.as_user('7e60000a-0000-4000-8000-000000000001');
select pg_temp.put('me', public.groomio_register(pg_temp.reg())::text);
select pg_temp.check(pg_temp.get('me')::jsonb @> '{"staff":true,"role":"owner","name":"Nadeesha Perera","business":{"name":"Shine Studio","status":"active"}}', 'owner of the new business');
select pg_temp.check(pg_temp.s('me') ->> 'role' = 'owner', 'signed in as owner afterwards');
select pg_temp.check(pg_temp.s('board') -> 'branches' = '[]', 'no salons yet');
select pg_temp.check(jsonb_array_length(pg_temp.s('dashboard') -> 'week') = 7, 'empty dashboard works');
select pg_temp.check(pg_temp.s('services') = '[]', 'no services yet');
select pg_temp.check(pg_temp.s('staff_list') = '[]', 'no staff yet');
select pg_temp.fails($$select public.groomio_register(pg_temp.reg('{"business":"Another"}'))$$, 'already_owner');
reset role;
select pg_temp.check((select owner_user_id from groomio_private.businesses where name = 'Shine Studio') = '7e60000a-0000-4000-8000-000000000001', 'business owned by the caller');

-- The first salon: pinned on the map, live at once, with the standard menu.
set local role authenticated;
select pg_temp.as_user('7e60000a-0000-4000-8000-000000000001');
select pg_temp.fails($$select pg_temp.s('add_branch', pg_temp.branch() - 'latitude')$$, 'invalid_location');
select pg_temp.fails($$select pg_temp.s('add_branch', pg_temp.branch('{"latitude":"6.9"}'))$$, 'invalid_location');
select pg_temp.fails($$select pg_temp.s('add_branch', pg_temp.branch('{"latitude":96}'))$$, 'invalid_location');
select pg_temp.put('b1', pg_temp.s('add_branch', pg_temp.branch()) ->> 'id');
select pg_temp.check(pg_temp.s('board') -> 'branches' @> '[{"name":"Colombo 05 Branch","slug":"shine-studio-colombo-05","status":"active","opensAt":"08:30","closesAt":"19:30","latitude":6.893500}]', 'first salon live and pinned');
select pg_temp.check(jsonb_array_length(pg_temp.s('services')) = 9, 'standard menu');
select pg_temp.check((select count(*) from jsonb_array_elements(pg_temp.s('services')) v where (v #>> array['branches', pg_temp.get('b1'), 'enabled'])::boolean) = 4, 'four switched on');
select pg_temp.check((select v #>> array['branches', pg_temp.get('b1'), 'price'] from jsonb_array_elements(pg_temp.s('services')) v where v ->> 'name' = 'Haircut')::numeric = 800, 'default haircut price');
-- Then a barber, by invitation.
select pg_temp.s('save_staff', jsonb_build_object('name', 'Kavindu Silva', 'role', 'barber', 'email', 'Kavindu@Example.invalid', 'branch', pg_temp.get('b1')));
-- A second salon copies the first salon's menu and prices.
select pg_temp.s('set_price', jsonb_build_object('branch', pg_temp.get('b1'), 'service', (select v ->> 'id' from jsonb_array_elements(pg_temp.s('services')) v where v ->> 'name' = 'Haircut'), 'price', 900));
select pg_temp.put('b2', pg_temp.s('add_branch', pg_temp.branch('{"name":"Nugegoda","latitude":6.8728,"longitude":79.888}')) ->> 'id');
select pg_temp.check((select v #>> array['branches', pg_temp.get('b2'), 'price'] from jsonb_array_elements(pg_temp.s('services')) v where v ->> 'name' = 'Haircut')::numeric = 900, 'second salon copies prices');
reset role;
select pg_temp.check((select map_url from groomio_private.branches where slug = 'shine-studio-nugegoda') = 'https://www.google.com/maps/search/?api=1&query=6.872800,79.888000', 'map link made from the pin');

-- Customers see the new salons straight away.
set local role anon;
select pg_temp.as_anon();
select pg_temp.check(jsonb_array_length(public.groomio_salons()) = 13, 'both new salons listed');
select pg_temp.check(public.groomio_salon('shine-studio-colombo-05') ->> 'name' = 'Shine Studio — Colombo 05', 'salon name format');
select pg_temp.check((public.groomio_salon('shine-studio-colombo-05') ->> 'latitude')::numeric = 6.8935, 'customers see the pin');
select pg_temp.check(jsonb_array_length(public.groomio_salon('shine-studio-colombo-05') -> 'services') = 4, 'only switched-on services');
reset role;

-- The invited barber links by creating an account with that email, and cannot move pins.
set local role authenticated;
select pg_temp.as_user('7e60000a-0000-4000-8000-000000000002');
select pg_temp.check(pg_temp.s('me') #>> '{branch,name}' = 'Colombo 05 Branch', 'invited barber linked to the first salon');
select pg_temp.fails($$select pg_temp.s('update_branch', jsonb_build_object('branch', pg_temp.get('b1'), 'address', '22 Havelock Road', 'phone', '+94 11 250 1234',
  'opensAt', '09:00', 'closesAt', '20:00', 'window', 20, 'latePolicy', 'expire', 'latitude', 7, 'longitude', 80))$$, 'not_allowed');
reset role;

-- Another owner can use the same names; slugs are never reused.
set local role authenticated;
select pg_temp.as_user('7e60000a-0000-4000-8000-000000000003');
select pg_temp.check(public.groomio_register(pg_temp.reg('{"name":"Ruwan Silva"}')) ->> 'role' = 'owner', 'another owner signs up');
select pg_temp.s('add_branch', pg_temp.branch());
reset role;
select pg_temp.check(exists (select 1 from groomio_private.branches where slug = 'shine-studio-colombo-05-2'), 'second business gets a numbered slug');

rollback;
