-- Groomio v2, step 6: salon owners register their own salon from the Business app.
-- groomio_register(data) is called by the signed-in owner right after they create their account.
-- It creates, in one transaction: the business, the owner's staff record linked to the caller,
-- the first salon (branch) and any extra branches, the service menu with per-branch starting
-- prices, and staff invitations. There is no platform approval (decision of 3 December 2026:
-- owners and customers only, nobody in between), so the salons appear in the Customer app at once.

-- A unique branch slug from the business and branch names, e.g. "royal-salon-kandy".
create or replace function groomio_private.branch_slug(p_business text, p_branch text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  base text := left(trim(both '-' from regexp_replace(lower(replace(coalesce(p_business, '') || ' ' || coalesce(p_branch, ''), '''', '')), '[^a-z0-9]+', '-', 'g')), 52);
  n integer := 1;
begin
  if char_length(base) < 3 then base := 'salon-' || base; end if;
  while exists (select 1 from groomio_private.branches x where x.slug = base || case when n = 1 then '' else '-' || n end) loop
    n := n + 1;
  end loop;
  return base || case when n = 1 then '' else '-' || n end;
end;
$$;

create or replace function public.groomio_register(p_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d jsonb := coalesce(p_data, '{}'::jsonb);
  uid uuid := auth.uid();
  em text;
  o jsonb := d -> 'owner';
  s jsonb := d -> 'salon';
  z groomio_private.businesses;
  a groomio_private.staff;
  b groomio_private.branches;
  ids uuid[] := '{}';
  first_branch uuid;
  x jsonb;
  v jsonb;
  sid uuid;
  nm text;
  bname text;
  hue integer := 150 + floor(random() * 60)::integer;
  i integer := 0;
begin
  if uid is null then raise exception 'sign_in_required'; end if;
  if jsonb_typeof(d) <> 'object' or jsonb_typeof(o) <> 'object' or jsonb_typeof(s) <> 'object' then raise exception 'invalid_request'; end if;
  select lower(u.email) into em from auth.users u where u.id = uid;

  -- Owner -----------------------------------------------------------------------------------
  nm := btrim(coalesce(o ->> 'name', ''));
  if char_length(nm) not between 2 and 40 then raise exception 'invalid_owner_name'; end if;
  if coalesce(o ->> 'phone', '') !~ '^\+?[0-9 ]{7,20}$' then raise exception 'invalid_phone'; end if;

  -- Salon -----------------------------------------------------------------------------------
  if char_length(btrim(coalesce(s ->> 'name', ''))) not between 2 and 60 then raise exception 'invalid_salon_name'; end if;
  if char_length(btrim(coalesce(s ->> 'address', ''))) not between 4 and 160 then raise exception 'invalid_address'; end if;
  if coalesce(s ->> 'phone', '') !~ '^\+?[0-9 ]{7,20}$' then raise exception 'invalid_phone'; end if;
  if nullif(btrim(coalesce(s ->> 'mapUrl', '')), '') is not null and btrim(s ->> 'mapUrl') !~ '^https://' then raise exception 'invalid_map'; end if;
  if char_length(coalesce(s ->> 'description', '')) > 500 then raise exception 'invalid_request'; end if;

  -- Services: at least one switched on with a starting price, names unique ---------------------
  if jsonb_typeof(d -> 'services') <> 'array' or jsonb_array_length(d -> 'services') not between 1 and 40 then raise exception 'invalid_services'; end if;
  if not exists (select 1 from jsonb_array_elements(d -> 'services') e
                 where coalesce((e ->> 'enabled')::boolean, false) and coalesce((e ->> 'price')::numeric, 0) > 0) then
    raise exception 'no_service';
  end if;
  if (select count(distinct lower(btrim(e ->> 'name'))) from jsonb_array_elements(d -> 'services') e) <> jsonb_array_length(d -> 'services') then
    raise exception 'service_exists';
  end if;

  -- Staff: at least one barber, emails unique -------------------------------------------------
  if jsonb_typeof(coalesce(d -> 'staff', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(d -> 'staff', '[]'::jsonb)) > 50 then raise exception 'invalid_request'; end if;
  if not exists (select 1 from jsonb_array_elements(coalesce(d -> 'staff', '[]'::jsonb)) e where e ->> 'role' = 'barber') then raise exception 'no_barber'; end if;
  if (select count(*) from jsonb_array_elements(coalesce(d -> 'staff', '[]'::jsonb)) e where nullif(btrim(e ->> 'email'), '') is not null)
     <> (select count(distinct lower(btrim(e ->> 'email'))) from jsonb_array_elements(coalesce(d -> 'staff', '[]'::jsonb)) e where nullif(btrim(e ->> 'email'), '') is not null) then
    raise exception 'duplicate_email';
  end if;
  if jsonb_typeof(coalesce(d -> 'branches', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(d -> 'branches', '[]'::jsonb)) > 20 then raise exception 'invalid_request'; end if;

  -- Business and owner ------------------------------------------------------------------------
  insert into groomio_private.businesses (name, blurb, owner_user_id, status)
  values (btrim(s ->> 'name'), left(btrim(coalesce(s ->> 'description', '')), 160), uid, 'active')
  returning * into z;
  insert into groomio_private.staff (business_id, user_id, name, role, email, phone)
  values (z.id, uid, nm, 'owner', em, btrim(o ->> 'phone'))
  returning * into a;
  update groomio_private.profiles set display_name = nm where user_id = uid and coalesce(display_name, '') = '';

  -- Branches: the first salon, then any extras ----------------------------------------------------
  for x in select value from jsonb_array_elements(
      jsonb_build_array(jsonb_build_object('name', coalesce(nullif(btrim(s ->> 'branch'), ''), 'Main'), 'address', s ->> 'address', 'phone', s ->> 'phone',
        'opensAt', s ->> 'opensAt', 'closesAt', s ->> 'closesAt', 'mapUrl', s ->> 'mapUrl', 'description', s ->> 'description'))
      || coalesce(d -> 'branches', '[]'::jsonb)) loop
    bname := btrim(coalesce(x ->> 'name', ''));
    if char_length(bname) not between 2 and 40 then raise exception 'invalid_branch_name'; end if;
    if char_length(btrim(coalesce(x ->> 'address', ''))) not between 4 and 160 then raise exception 'invalid_address'; end if;
    if coalesce(x ->> 'phone', '') !~ '^\+?[0-9 ]{7,20}$' then raise exception 'invalid_phone'; end if;
    begin
      insert into groomio_private.branches (business_id, slug, name, area, address, phone, map_url, description, opens_at, closes_at, status, hue)
      values (z.id, groomio_private.branch_slug(z.name, regexp_replace(bname, '\s+Branch$', '', 'i')),
        case when bname ~* 'branch$' then bname else bname || ' Branch' end, regexp_replace(bname, '\s+Branch$', '', 'i'),
        btrim(x ->> 'address'), btrim(x ->> 'phone'), nullif(btrim(coalesce(x ->> 'mapUrl', '')), ''), left(btrim(coalesce(x ->> 'description', '')), 500),
        coalesce(nullif(x ->> 'opensAt', '')::time, '09:00'), coalesce(nullif(x ->> 'closesAt', '')::time, '20:00'), 'active', (hue + i * 6) % 360)
      returning * into b;
    exception when check_violation or invalid_datetime_format or datetime_field_overflow or invalid_text_representation then
      raise exception 'invalid_hours';
    end;
    ids := ids || b.id;
    i := i + 1;
  end loop;
  first_branch := ids[1];

  -- Services and starting prices at every branch ---------------------------------------------------
  i := 0;
  for v in select value from jsonb_array_elements(d -> 'services') loop
    i := i + 1;
    nm := btrim(coalesce(v ->> 'name', ''));
    if char_length(nm) not between 2 and 40 then raise exception 'invalid_service_name'; end if;
    begin
      if coalesce((v ->> 'price')::numeric, -1) not between 0 and 1000000 then raise exception 'invalid_amount'; end if;
      if coalesce((v ->> 'minutes')::integer, 20) not between 5 and 240 then raise exception 'invalid_minutes'; end if;
    exception when invalid_text_representation then raise exception 'invalid_amount';
    end;
    insert into groomio_private.services (business_id, code, name, icon, default_minutes, hair_service, sort)
    values (z.id, case when coalesce(v ->> 'code', '') ~ '^[a-z]{2,20}$' then v ->> 'code' end, nm,
      case when v ->> 'icon' in ('scissors', 'spark', 'user', 'users', 'plus') then v ->> 'icon' else 'scissors' end,
      coalesce((v ->> 'minutes')::integer, 20), coalesce((v ->> 'hair')::boolean, false), i)
    returning id into sid;
    insert into groomio_private.branch_services (branch_id, service_id, starting_price, enabled)
    select bid, sid, round((v ->> 'price')::numeric), coalesce((v ->> 'enabled')::boolean, false) from unnest(ids) bid;
  end loop;

  -- Staff invitations at the first salon: each person creates their own password with that email.
  for x in select value from jsonb_array_elements(coalesce(d -> 'staff', '[]'::jsonb)) loop
    nm := btrim(coalesce(x ->> 'name', ''));
    if char_length(nm) not between 2 and 40 then raise exception 'invalid_name'; end if;
    if coalesce(x ->> 'role', '') not in ('manager', 'receptionist', 'barber') then raise exception 'invalid_request'; end if;
    if nullif(btrim(coalesce(x ->> 'email', '')), '') is not null and lower(btrim(x ->> 'email')) !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'invalid_email'; end if;
    insert into groomio_private.staff (business_id, branch_id, name, role, specialty, email)
    values (z.id, first_branch, nm, x ->> 'role', left(btrim(coalesce(x ->> 'specialty', '')), 50), nullif(lower(btrim(coalesce(x ->> 'email', ''))), ''));
  end loop;

  return groomio_private.staff_me_json(a) || jsonb_build_object('staff', true);
end;
$$;

revoke all on function public.groomio_register(jsonb) from public, anon;
grant execute on function public.groomio_register(jsonb) to authenticated;
revoke all on all functions in schema groomio_private from public, anon, authenticated;
