-- Groomio v2, step 2: core schema.
-- All tables live in groomio_private, which the Data API does not expose and client roles
-- cannot use. Clients reach data only through the security-definer functions in public
-- (see the customer API migration). RLS is enabled on every table with no policies as a
-- second barrier. Money uses numeric(12,2).

create schema if not exists groomio_private;
revoke all on schema groomio_private from public;
revoke all on schema groomio_private from anon, authenticated;

create or replace function groomio_private.touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Server secret used to derive and hash arrival codes. Never returned to any client.
create table groomio_private.app_secrets (
  name text primary key,
  value bytea not null check (octet_length(value) >= 32),
  created_at timestamptz not null default now()
);
insert into groomio_private.app_secrets (name, value)
values ('arrival_code', uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()));

-- Accounts --------------------------------------------------------------------------------

create table groomio_private.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 40),
  phone text check (phone is null or phone ~ '^\+?[0-9 ]{7,20}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on groomio_private.profiles
  for each row execute function groomio_private.touch();

create table groomio_private.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Only the display name is copied from sign-up metadata. It never grants a role.
create or replace function groomio_private.provision_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into groomio_private.profiles (user_id, display_name)
  values (new.id, left(btrim(coalesce(new.raw_user_meta_data ->> 'name', '')), 40))
  on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke all on function groomio_private.provision_profile() from public;
create trigger groomio_provision_profile after insert on auth.users
  for each row execute function groomio_private.provision_profile();
insert into groomio_private.profiles (user_id) select id from auth.users on conflict do nothing;

-- Businesses and branches -----------------------------------------------------------------

create table groomio_private.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  blurb text not null default '' check (char_length(blurb) <= 160),
  owner_user_id uuid references auth.users (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'active', 'suspended', 'rejected')),
  commission_per_service numeric(12,2) not null default 30 check (commission_per_service >= 0),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger businesses_touch before update on groomio_private.businesses
  for each row execute function groomio_private.touch();

create table groomio_private.branches (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references groomio_private.businesses (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,59}$'),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  area text not null check (char_length(btrim(area)) between 2 and 60),
  address text not null check (char_length(btrim(address)) between 4 and 160),
  phone text not null check (phone ~ '^\+?[0-9 ]{7,20}$'),
  map_url text check (map_url is null or map_url ~ '^https://'),
  latitude numeric(9,6) check (latitude between -90 and 90),
  longitude numeric(9,6) check (longitude between -180 and 180),
  description text not null default '' check (char_length(description) <= 500),
  logo_path text,
  photo_paths text[] not null default '{}',
  timezone text not null default 'Asia/Colombo',
  opens_at time not null default '09:00',
  closes_at time not null default '20:00',
  accepting boolean not null default true,
  status text not null default 'pending' check (status in ('pending', 'active', 'suspended')),
  arrival_window_minutes integer not null default 20 check (arrival_window_minutes between 5 and 120),
  late_policy text not null default 'expire' check (late_policy in ('expire', 'moveback')),
  hue integer not null default 174 check (hue between 0 and 359),
  verify_failures integer not null default 0,
  verify_locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (closes_at > opens_at)
);
create index branches_business_idx on groomio_private.branches (business_id);
create trigger branches_touch before update on groomio_private.branches
  for each row execute function groomio_private.touch();

-- Services: names belong to the business, starting prices to each branch -------------------

create table groomio_private.services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references groomio_private.businesses (id) on delete cascade,
  code text check (code is null or code ~ '^[a-z]{2,20}$'),
  name text not null check (char_length(btrim(name)) between 2 and 40),
  description text not null default '' check (char_length(description) <= 200),
  icon text not null default 'scissors' check (icon in ('scissors', 'spark', 'user', 'users', 'plus')),
  default_minutes integer not null default 25 check (default_minutes between 5 and 240),
  hair_service boolean not null default false,
  sort integer not null default 100,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, name)
);
create trigger services_touch before update on groomio_private.services
  for each row execute function groomio_private.touch();

create table groomio_private.branch_services (
  branch_id uuid not null references groomio_private.branches (id) on delete cascade,
  service_id uuid not null references groomio_private.services (id) on delete cascade,
  starting_price numeric(12,2) not null check (starting_price >= 0),
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (branch_id, service_id)
);
create trigger branch_services_touch before update on groomio_private.branch_services
  for each row execute function groomio_private.touch();

-- Starting-price history survives later price changes.
create table groomio_private.service_price_history (
  id bigint generated always as identity primary key,
  branch_id uuid not null references groomio_private.branches (id) on delete cascade,
  service_id uuid not null references groomio_private.services (id) on delete cascade,
  starting_price numeric(12,2) not null,
  changed_by uuid references auth.users (id) on delete set null,
  changed_at timestamptz not null default now()
);
create or replace function groomio_private.log_price() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.starting_price is distinct from old.starting_price then
    insert into groomio_private.service_price_history (branch_id, service_id, starting_price, changed_by)
    values (new.branch_id, new.service_id, new.starting_price, auth.uid());
  end if;
  return new;
end;
$$;
create trigger branch_services_price_log after insert or update on groomio_private.branch_services
  for each row execute function groomio_private.log_price();

-- Staff -----------------------------------------------------------------------------------

create table groomio_private.staff (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references groomio_private.businesses (id) on delete cascade,
  branch_id uuid references groomio_private.branches (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 2 and 60),
  role text not null check (role in ('owner', 'manager', 'receptionist', 'barber')),
  specialty text not null default '' check (char_length(specialty) <= 80),
  email text,
  phone text,
  status text not null default 'available' check (status in ('available', 'break', 'unavailable', 'offline')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, user_id),
  check (role = 'owner' or branch_id is not null)
);
create index staff_branch_idx on groomio_private.staff (branch_id) where active;
create index staff_user_idx on groomio_private.staff (user_id) where user_id is not null;
create trigger staff_touch before update on groomio_private.staff
  for each row execute function groomio_private.touch();

-- Hairstyle catalogue ---------------------------------------------------------------------

create table groomio_private.hairstyle_categories (
  id text primary key check (id ~ '^[0-9A-Za-z_]{2,60}$'),
  name text not null,
  sort integer not null default 100
);

create table groomio_private.hairstyles (
  id text primary key check (id ~ '^[a-z0-9-]{2,80}$'),
  category_id text not null references groomio_private.hairstyle_categories (id),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  description text not null default '',
  how_to_style text not null default '',
  thumb_path text,
  sort integer not null default 100,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index hairstyles_category_idx on groomio_private.hairstyles (category_id, sort);
create trigger hairstyles_touch before update on groomio_private.hairstyles
  for each row execute function groomio_private.touch();

create table groomio_private.hairstyle_images (
  id bigint generated always as identity primary key,
  hairstyle_id text not null references groomio_private.hairstyles (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 30),
  path text not null,
  sort integer not null default 0,
  unique (hairstyle_id, label)
);

create table groomio_private.favourites (
  user_id uuid not null references auth.users (id) on delete cascade,
  hairstyle_id text not null references groomio_private.hairstyles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, hairstyle_id)
);

-- Queue -----------------------------------------------------------------------------------

create table groomio_private.queue_entries (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references groomio_private.branches (id) on delete restrict,
  service_day date not null,
  token_number integer not null check (token_number > 0),
  token text generated always as ('UN' || lpad(token_number::text, 3, '0')) stored,
  entry_type text not null check (entry_type in ('remote', 'walkin', 'appointment')),
  status text not null check (status in ('not_arrived', 'arrived', 'waiting', 'in_service', 'completed', 'cancelled', 'absent', 'expired')),
  customer_user_id uuid references auth.users (id) on delete set null,
  access_key_hash bytea not null unique,
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 40),
  service_id uuid not null references groomio_private.services (id),
  service_name text not null,
  starting_price numeric(12,2) not null check (starting_price >= 0),
  service_minutes integer not null default 25,
  preferred_barber_id uuid references groomio_private.staff (id) on delete set null,
  barber_id uuid references groomio_private.staff (id) on delete set null,
  hairstyle_id text references groomio_private.hairstyles (id) on delete set null,
  style_alert boolean not null default false,
  notes text not null default '' check (char_length(notes) <= 160),
  joined_at timestamptz not null default now(),
  position_at timestamptz not null default now(),
  ahead_at_join integer not null default 0,
  arrival_deadline timestamptz,
  arrival_code_hash bytea,
  arrival_code_gen smallint not null default 0,
  arrived_at timestamptz,
  late_moves smallint not null default 0,
  started_at timestamptz,
  completed_at timestamptz,
  ended_at timestamptz,
  price_status text check (price_status in ('proposed', 'agreed', 'discuss')),
  proposed_price numeric(12,2) check (proposed_price >= 0),
  agreed_price numeric(12,2) check (agreed_price >= 0),
  collected_amount numeric(12,2) check (collected_amount >= 0),
  outstanding_amount numeric(12,2) check (outstanding_amount >= 0),
  payment_status text check (payment_status in ('paid', 'partial', 'unpaid')),
  payment_method text check (payment_method in ('cash', 'card', 'transfer', 'other')),
  completion_notes text check (char_length(completion_notes) <= 200),
  commission_amount numeric(12,2) not null default 0 check (commission_amount >= 0),
  appointment_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (branch_id, service_day, token_number),
  check (status <> 'completed' or (agreed_price is not null and collected_amount is not null and completed_at is not null)),
  check (status <> 'not_arrived' or arrival_deadline is not null)
);
-- Arrival codes are unique among the live codes of a branch; spent codes are nulled.
create unique index queue_entries_code_idx on groomio_private.queue_entries (branch_id, arrival_code_hash)
  where arrival_code_hash is not null;
create index queue_entries_active_idx on groomio_private.queue_entries (branch_id, position_at, id)
  where status in ('not_arrived', 'arrived', 'waiting', 'in_service');
create index queue_entries_deadline_idx on groomio_private.queue_entries (arrival_deadline)
  where status = 'not_arrived';
create index queue_entries_customer_idx on groomio_private.queue_entries (customer_user_id, joined_at desc)
  where customer_user_id is not null;
create trigger queue_entries_touch before update on groomio_private.queue_entries
  for each row execute function groomio_private.touch();

create table groomio_private.queue_events (
  id bigint generated always as identity primary key,
  entry_id uuid not null references groomio_private.queue_entries (id) on delete cascade,
  kind text not null check (kind in ('joined', 'status', 'price', 'style', 'verify', 'note', 'reassign', 'payment')),
  from_status text,
  to_status text,
  amount numeric(12,2),
  from_style text,
  to_style text,
  actor_user_id uuid,
  actor_label text not null,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index queue_events_entry_idx on groomio_private.queue_events (entry_id, id);

-- Every staff arrival-verification attempt, successful or not (no codes are stored).
create table groomio_private.verify_attempts (
  id bigint generated always as identity primary key,
  branch_id uuid not null references groomio_private.branches (id) on delete cascade,
  actor_user_id uuid,
  entry_id uuid references groomio_private.queue_entries (id) on delete set null,
  success boolean not null,
  reason text not null,
  created_at timestamptz not null default now()
);

-- Failed "reopen my queue" attempts, keyed by token, to slow guessing of private keys.
create table groomio_private.reopen_failures (
  token text primary key,
  failures integer not null default 0,
  locked_until timestamptz
);

create table groomio_private.queue_photos (
  entry_id uuid primary key references groomio_private.queue_entries (id) on delete cascade,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  data bytea not null check (octet_length(data) between 100 and 600000),
  created_at timestamptz not null default now()
);

-- Reviews and notifications ---------------------------------------------------------------

create table groomio_private.reviews (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null unique references groomio_private.queue_entries (id) on delete cascade,
  branch_id uuid not null references groomio_private.branches (id) on delete cascade,
  barber_id uuid references groomio_private.staff (id) on delete set null,
  customer_user_id uuid references auth.users (id) on delete set null,
  reviewer_name text not null,
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 200),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index reviews_branch_idx on groomio_private.reviews (branch_id, created_at desc) where not hidden;
create index reviews_customer_idx on groomio_private.reviews (customer_user_id) where customer_user_id is not null;

create table groomio_private.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  entry_id uuid references groomio_private.queue_entries (id) on delete cascade,
  kind text not null default 'info' check (kind in ('join', 'turn', 'price', 'done', 'alert', 'info')),
  message text not null check (char_length(message) <= 300),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (user_id is not null or entry_id is not null)
);
create index notifications_user_idx on groomio_private.notifications (user_id, created_at desc) where user_id is not null;
create index notifications_entry_idx on groomio_private.notifications (entry_id) where entry_id is not null;

-- Sales and commission: one row per completed entry, so a repeated completion cannot
-- create duplicate revenue or commission.

create table groomio_private.sales (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null unique references groomio_private.queue_entries (id) on delete restrict,
  business_id uuid not null references groomio_private.businesses (id) on delete cascade,
  branch_id uuid not null references groomio_private.branches (id) on delete cascade,
  barber_id uuid references groomio_private.staff (id) on delete set null,
  service_id uuid references groomio_private.services (id) on delete set null,
  service_name text not null,
  starting_price numeric(12,2) not null,
  agreed_price numeric(12,2) not null,
  collected_amount numeric(12,2) not null,
  outstanding_amount numeric(12,2) not null default 0,
  payment_status text not null check (payment_status in ('paid', 'partial', 'unpaid')),
  payment_method text check (payment_method in ('cash', 'card', 'transfer', 'other')),
  sale_day date not null,
  created_at timestamptz not null default now()
);
create index sales_branch_day_idx on groomio_private.sales (branch_id, sale_day);

create table groomio_private.commission_records (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null unique references groomio_private.queue_entries (id) on delete restrict,
  business_id uuid not null references groomio_private.businesses (id) on delete cascade,
  branch_id uuid not null references groomio_private.branches (id) on delete cascade,
  amount numeric(12,2) not null check (amount >= 0),
  service_day date not null,
  settled_at timestamptz,
  created_at timestamptz not null default now()
);
create index commission_branch_day_idx on groomio_private.commission_records (branch_id, service_day);

-- Appointments ----------------------------------------------------------------------------

create table groomio_private.appointments (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references groomio_private.branches (id) on delete cascade,
  customer_user_id uuid not null references auth.users (id) on delete cascade,
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 40),
  service_id uuid not null references groomio_private.services (id),
  service_name text not null,
  starting_price numeric(12,2) not null,
  barber_id uuid references groomio_private.staff (id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'requested' check (status in ('requested', 'accepted', 'rejected', 'cancelled', 'completed', 'no_show')),
  notes text not null default '' check (char_length(notes) <= 160),
  decided_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null,
  queue_entry_id uuid references groomio_private.queue_entries (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index appointments_branch_time_idx on groomio_private.appointments (branch_id, starts_at)
  where status in ('requested', 'accepted');
create index appointments_customer_idx on groomio_private.appointments (customer_user_id, starts_at desc);
create trigger appointments_touch before update on groomio_private.appointments
  for each row execute function groomio_private.touch();
alter table groomio_private.queue_entries
  add constraint queue_entries_appointment_fk foreign key (appointment_id)
  references groomio_private.appointments (id) on delete set null;

-- RLS on, no policies: client roles have no direct table access at all.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'groomio_private' loop
    execute format('alter table groomio_private.%I enable row level security', t.tablename);
    execute format('revoke all on groomio_private.%I from public, anon, authenticated', t.tablename);
  end loop;
end;
$$;

-- Helpers ---------------------------------------------------------------------------------

create or replace function groomio_private.secret() returns bytea
language sql stable security definer set search_path = '' as $$
  select value from groomio_private.app_secrets where name = 'arrival_code';
$$;

-- Six digits derived from the server secret and the entry, so only the server can show
-- the code again to its owner. Leading zeros are kept.
create or replace function groomio_private.arrival_code(p_entry uuid, p_gen smallint) returns text
language sql stable security definer set search_path = '' as $$
  select lpad((('x' || substr(encode(sha256(groomio_private.secret()
    || convert_to('code:' || p_entry::text || ':' || p_gen::text, 'UTF8')), 'hex'), 1, 12))::bit(48)::bigint % 1000000)::text, 6, '0');
$$;

create or replace function groomio_private.arrival_code_hash(p_branch uuid, p_code text) returns bytea
language sql stable security definer set search_path = '' as $$
  select sha256(groomio_private.secret() || convert_to('arrival:' || p_branch::text || ':' || p_code, 'UTF8'));
$$;

create or replace function groomio_private.key_hash(p_key text) returns bytea
language sql immutable set search_path = '' as $$
  select sha256(convert_to('queue-key:' || upper(btrim(coalesce(p_key, ''))), 'UTF8'));
$$;

-- Six characters from an unambiguous alphabet, from gen_random_uuid's random bytes.
create or replace function groomio_private.new_queue_key() returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', (get_byte(b, i) % 31) + 1, 1), '' order by i)
  from (select uuid_send(gen_random_uuid()) as b) x, generate_series(0, 5) as i;
$$;

-- Gives an entry a fresh arrival code that is unique among the branch's live codes.
create or replace function groomio_private.issue_arrival_code(p_entry uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e groomio_private.queue_entries;
  g smallint;
  h bytea;
begin
  select * into e from groomio_private.queue_entries where id = p_entry for update;
  g := e.arrival_code_gen;
  for i in 1..60 loop
    g := g + 1;
    h := groomio_private.arrival_code_hash(e.branch_id, groomio_private.arrival_code(e.id, g));
    begin
      update groomio_private.queue_entries set arrival_code_gen = g, arrival_code_hash = h where id = e.id;
      return;
    exception when unique_violation then
      null;
    end;
  end loop;
  raise exception 'code_unavailable';
end;
$$;

create or replace function groomio_private.branch_day(p_branch uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone b.timezone)::date from groomio_private.branches b where b.id = p_branch;
$$;

create or replace function groomio_private.branch_is_open(b groomio_private.branches) returns boolean
language sql stable set search_path = '' as $$
  select b.status = 'active' and b.accepting
    and (now() at time zone b.timezone)::time >= b.opens_at
    and (now() at time zone b.timezone)::time < b.closes_at;
$$;

create or replace function groomio_private.salon_name(p_branch uuid) returns text
language sql stable security definer set search_path = '' as $$
  select z.name || ' — ' || regexp_replace(b.name, '\s+Branch$', '')
  from groomio_private.branches b join groomio_private.businesses z on z.id = b.business_id
  where b.id = p_branch;
$$;

create or replace function groomio_private.is_active(p_status text) returns boolean
language sql immutable set search_path = '' as $$
  select p_status in ('not_arrived', 'arrived', 'waiting', 'in_service');
$$;

create or replace function groomio_private.notify(p_entry uuid, p_message text, p_kind text default 'info')
returns void language sql security definer set search_path = '' as $$
  insert into groomio_private.notifications (user_id, entry_id, kind, message)
  select e.customer_user_id, e.id, p_kind, p_message from groomio_private.queue_entries e where e.id = p_entry;
$$;

create or replace function groomio_private.log_event(
  p_entry uuid, p_kind text, p_actor text, p_note text default '',
  p_from text default null, p_to text default null, p_amount numeric default null
) returns void language sql security definer set search_path = '' as $$
  insert into groomio_private.queue_events (entry_id, kind, actor_user_id, actor_label, note, from_status, to_status, amount)
  values (p_entry, p_kind, auth.uid(), p_actor, coalesce(p_note, ''), p_from, p_to, p_amount);
$$;

-- Applies the late-arrival policy to every remote entry whose deadline has passed. Runs at
-- the start of every API call, so the server deadline is always authoritative.
create or replace function groomio_private.process_expiry() returns void
language plpgsql security definer set search_path = '' as $$
declare
  e record;
begin
  for e in
    select q.id, q.late_moves, b.late_policy, b.arrival_window_minutes, b.id as branch_id
    from groomio_private.queue_entries q join groomio_private.branches b on b.id = q.branch_id
    where q.status = 'not_arrived' and q.arrival_deadline < now()
    for update of q skip locked
  loop
    if e.late_policy = 'moveback' and e.late_moves = 0 then
      update groomio_private.queue_entries
      set late_moves = 1, position_at = now(), arrival_deadline = now() + make_interval(mins => e.arrival_window_minutes)
      where id = e.id;
      perform groomio_private.log_event(e.id, 'status', 'System', 'Moved to the end of the queue after the arrival time ended');
      perform groomio_private.notify(e.id, 'You did not arrive in time, so you were moved to the end of the queue. You have another '
        || e.arrival_window_minutes || ' minutes.', 'alert');
    else
      update groomio_private.queue_entries
      set status = 'expired', arrival_code_hash = null, ended_at = now()
      where id = e.id;
      perform groomio_private.log_event(e.id, 'status', 'System', 'Arrival time ended', 'not_arrived', 'expired');
      perform groomio_private.notify(e.id, 'Your arrival time ended and your place was released. You can rejoin the queue.', 'alert');
    end if;
  end loop;
end;
$$;

-- Number of live entries ahead of this one in its branch (people being served included).
create or replace function groomio_private.ahead_of(p_entry uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from groomio_private.queue_entries o
  join groomio_private.queue_entries e on e.id = p_entry
  where o.branch_id = e.branch_id and o.id <> e.id
    and o.status in ('not_arrived', 'arrived', 'waiting', 'in_service')
    and (o.position_at, o.id) < (e.position_at, e.id);
$$;

-- Short public reviewer name, e.g. "Sameera K."
create or replace function groomio_private.short_name(p_name text) returns text
language sql immutable set search_path = '' as $$
  select case
    when array_length(parts, 1) >= 2 then initcap(parts[1]) || ' ' || upper(left(parts[2], 1)) || '.'
    else initcap(coalesce(parts[1], 'Customer'))
  end
  from (select regexp_split_to_array(btrim(coalesce(p_name, '')), '\s+') as parts) x;
$$;

-- Default expense categories are created per business in the finance phase.

-- Public hairstyle images bucket (read-only for clients; uploads use the service role).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hairstyles', 'hairstyles', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branch-media', 'branch-media', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

revoke all on all functions in schema groomio_private from public, anon, authenticated;
alter default privileges in schema groomio_private revoke all on functions from public;
