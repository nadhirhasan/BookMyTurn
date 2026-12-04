-- Groomio v2, step 6: salon owners sign up from the Business app (decision of 3 December 2026).
-- Signing up asks only for the owner's name, mobile number, business name, email and password.
-- Everything else is optional and added later from inside the app: salons (branches), services and
-- staff. There is no platform approval: owners and customers only, nobody in between, so a salon
-- appears in the Customer app as soon as the owner adds it. Every salon is pinned on a map, and its
-- Google Maps link is made from the pin.

-- Map pins --------------------------------------------------------------------------------------

create or replace function groomio_private.point_map_url(p_lat numeric, p_lng numeric) returns text
language sql immutable set search_path = '' as $$
  select 'https://www.google.com/maps/search/?api=1&query=' || round(p_lat, 6)::text || ',' || round(p_lng, 6)::text;
$$;

-- A latitude and longitude from client JSON, or an invalid_location error.
create or replace function groomio_private.json_point(x jsonb, out lat numeric, out lng numeric)
language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(x -> 'latitude') is distinct from 'number' or jsonb_typeof(x -> 'longitude') is distinct from 'number' then
    raise exception 'invalid_location';
  end if;
  lat := round((x ->> 'latitude')::numeric, 6);
  lng := round((x ->> 'longitude')::numeric, 6);
  if lat not between -90 and 90 or lng not between -180 and 180 or (lat = 0 and lng = 0) then raise exception 'invalid_location'; end if;
end;
$$;

-- Branch JSON for the Business app, now with its pin.
create or replace function groomio_private.branch_json(b groomio_private.branches) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'slug', b.slug, 'name', b.name, 'short', regexp_replace(b.name, '\s+Branch$', ''),
    'salon', groomio_private.salon_name(b.id), 'area', b.area, 'address', b.address, 'phone', b.phone, 'status', b.status,
    'accepting', b.accepting, 'open', groomio_private.branch_is_open(b),
    'opensAt', to_char(b.opens_at, 'HH24:MI'), 'closesAt', to_char(b.closes_at, 'HH24:MI'),
    'window', b.arrival_window_minutes, 'latePolicy', b.late_policy,
    'latitude', b.latitude, 'longitude', b.longitude,
    'verifyLockedMinutes', case when b.verify_locked_until > now()
      then ceil(extract(epoch from b.verify_locked_until - now()) / 60)::integer else 0 end,
    'services', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'price', bs.starting_price) order by v.sort, v.name)
      from groomio_private.branch_services bs join groomio_private.services v on v.id = bs.service_id
      where bs.branch_id = b.id and bs.enabled and v.active), '[]'::jsonb));
$$;

-- The standard service menu (the prototype's catalogue). The first four start switched on.
create or replace function groomio_private.default_services()
returns table (code text, name text, icon text, minutes integer, hair boolean, price numeric, enabled boolean, sort integer)
language sql immutable set search_path = '' as $$
  values ('haircut', 'Haircut', 'scissors', 25, true, 800::numeric, true, 1),
    ('beard', 'Beard trimming', 'scissors', 15, false, 500, true, 2),
    ('hairbeard', 'Haircut and beard', 'scissors', 35, true, 1200, true, 3),
    ('facial', 'Facial', 'spark', 45, false, 2000, true, 4),
    ('cleanup', 'Cleanup', 'spark', 30, false, 1000, false, 5),
    ('treatment', 'Hair treatment', 'spark', 50, false, 2500, false, 6),
    ('massage', 'Head massage', 'user', 15, false, 700, false, 7),
    ('kids', 'Children''s haircut', 'users', 20, true, 600, false, 8),
    ('baby', 'Baby haircut', 'users', 20, true, 500, false, 9);
$$;

create or replace function groomio_private.seed_services(p_business uuid) returns void
language sql security definer set search_path = '' as $$
  insert into groomio_private.services (business_id, code, name, icon, default_minutes, hair_service, sort)
  select p_business, c.code, c.name, c.icon, c.minutes, c.hair, c.sort from groomio_private.default_services() c
  on conflict (business_id, name) do nothing;
$$;

-- Sign-up ---------------------------------------------------------------------------------------

-- Called by the signed-in owner right after creating their account. Creates their business and
-- their owner record; salons, services and staff are added afterwards.
create or replace function public.groomio_register(p_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d jsonb := coalesce(p_data, '{}'::jsonb);
  uid uuid := auth.uid();
  em text;
  nm text := btrim(coalesce(d ->> 'name', ''));
  biz text := btrim(coalesce(d ->> 'business', ''));
  z groomio_private.businesses;
  a groomio_private.staff;
begin
  if uid is null then raise exception 'sign_in_required'; end if;
  if jsonb_typeof(d) <> 'object' then raise exception 'invalid_request'; end if;
  select lower(u.email) into em from auth.users u where u.id = uid;
  -- One business per owner account: further salons are added as branches.
  if exists (select 1 from groomio_private.staff t join groomio_private.businesses y on y.id = t.business_id
             where t.user_id = uid and t.role = 'owner' and t.active and y.status <> 'rejected') then
    raise exception 'already_owner';
  end if;
  if char_length(nm) not between 2 and 40 then raise exception 'invalid_owner_name'; end if;
  if coalesce(d ->> 'phone', '') !~ '^\+?[0-9 ]{7,20}$' or char_length(regexp_replace(d ->> 'phone', '\D', '', 'g')) < 9 then
    raise exception 'invalid_phone';
  end if;
  if char_length(biz) not between 2 and 60 then raise exception 'invalid_salon_name'; end if;

  insert into groomio_private.businesses (name, owner_user_id, status) values (biz, uid, 'active') returning * into z;
  insert into groomio_private.staff (business_id, user_id, name, role, email, phone)
  values (z.id, uid, nm, 'owner', em, btrim(d ->> 'phone')) returning * into a;
  update groomio_private.profiles set display_name = nm where user_id = uid and coalesce(display_name, '') = '';
  return groomio_private.staff_me_json(a) || jsonb_build_object('staff', true);
end;
$$;

revoke all on function public.groomio_register(jsonb) from public, anon;
grant execute on function public.groomio_register(jsonb) to authenticated;

-- Staff API, as in step 5, with map pins on add_branch and update_branch, and the standard menu for
-- the owner's first salon. ----------------------------------------------------------------------

create or replace function public.groomio_staff(p_action text, p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  d jsonb := coalesce(p_data, '{}'::jsonb);
  a groomio_private.staff;
  e groomio_private.queue_entries;
  b groomio_private.branches;
  t groomio_private.staff;
  r jsonb;
  j record;
  amt numeric;
  st text;
  nm text;
  new_slug text;
  n integer;
  sid uuid;
  pt record;
begin
  if jsonb_typeof(d) <> 'object' then raise exception 'invalid_request'; end if;
  if auth.uid() is null then raise exception 'sign_in_required'; end if;
  perform groomio_private.process_expiry();

  if p_action = 'me' then
    perform groomio_private.staff_link();
    begin
      a := groomio_private.staff_actor(d);
    exception when others then
      if sqlerrm = 'not_staff' then return jsonb_build_object('staff', false); end if;
      raise;
    end;
    return groomio_private.staff_me_json(a) || jsonb_build_object('staff', true);
  end if;

  a := groomio_private.staff_actor(d);

  case p_action

  when 'board' then
    return groomio_private.staff_board(a, d ->> 'branch');

  when 'dashboard' then
    if not groomio_private.staff_can(a, 'overview') then raise exception 'not_allowed'; end if;
    return groomio_private.staff_dashboard(a, d ->> 'branch');

  -- Queue -------------------------------------------------------------------------------
  when 'verify' then
    b := groomio_private.staff_branch(a, d ->> 'branch', 'arrive');
    if d ->> 'entry' is not null then e := groomio_private.staff_entry(a, d ->> 'entry', 'arrive'); end if;
    return groomio_private.engine_verify(b.id, d ->> 'code', e.id, a.name);

  when 'walkin' then
    b := groomio_private.staff_branch(a, d ->> 'branch', 'walkin');
    nm := nullif(btrim(coalesce(d ->> 'name', '')), '');
    if nm is not null and char_length(nm) > 40 then raise exception 'invalid_name'; end if;
    select * into j from groomio_private.engine_join(b.id, groomio_private.as_uuid(d ->> 'service'),
      groomio_private.as_uuid(nullif(d ->> 'barber', 'any')), nullif(d ->> 'style', ''), d ->> 'notes',
      coalesce(nm, 'Walk-in guest'), null, 'walkin', a.name);
    return groomio_private.staff_entry_json(j.entry_id);

  when 'assign' then
    e := groomio_private.staff_entry(a, d ->> 'entry', 'assign');
    if e.status not in ('not_arrived', 'arrived', 'waiting') then raise exception 'invalid_transition'; end if;
    if nullif(d ->> 'barber', 'any') is not null then
      select * into t from groomio_private.staff
      where id = groomio_private.as_uuid(d ->> 'barber') and branch_id = e.branch_id and role = 'barber' and active
        and status in ('available', 'break');
      if not found then raise exception 'barber_unavailable'; end if;
    end if;
    update groomio_private.queue_entries set barber_id = t.id where id = e.id;
    perform groomio_private.log_event(e.id, 'reassign', a.name, coalesce('Assigned to ' || t.name, 'Any barber'));
    return groomio_private.staff_entry_json(e.id);

  when 'absent' then
    e := groomio_private.staff_entry(a, d ->> 'entry', 'absent');
    perform groomio_private.engine_absent(e.id, a.name);
    return groomio_private.staff_entry_json(e.id);

  when 'cancel' then
    e := groomio_private.staff_entry(a, d ->> 'entry', 'cancel');
    if e.status = 'in_service' then raise exception 'service_started'; end if;
    perform groomio_private.engine_cancel(e.id, false, a.name);
    return groomio_private.staff_entry_json(e.id);

  when 'reinstate' then
    e := groomio_private.staff_entry(a, d ->> 'entry', 'arrive');
    perform groomio_private.engine_reinstate(e.id, a.name);
    return groomio_private.staff_entry_json(e.id);

  when 'resend' then
    e := groomio_private.staff_entry(a, d ->> 'entry', 'queue');
    if not groomio_private.is_active(e.status) then raise exception 'invalid_transition'; end if;
    if e.customer_user_id is null then raise exception 'no_account'; end if;
    perform groomio_private.notify(e.id, 'Reminder: your queue code is ' || e.token || ' at ' || groomio_private.salon_name(e.branch_id) || '.', 'turn');
    return jsonb_build_object('ok', true);

  when 'photo' then
    if not groomio_private.staff_can(a, 'queue') and not groomio_private.staff_can(a, 'serve') then raise exception 'not_allowed'; end if;
    e := groomio_private.staff_entry(a, d ->> 'entry', case when a.role = 'barber' then 'serve' else 'queue' end);
    update groomio_private.queue_entries set style_alert = false where id = e.id and style_alert;
    return (select jsonb_build_object('mime', p.mime, 'data', encode(p.data, 'base64'))
      from groomio_private.queue_photos p where p.entry_id = e.id);

  when 'seen' then
    if not groomio_private.staff_can(a, 'queue') and not groomio_private.staff_can(a, 'serve') then raise exception 'not_allowed'; end if;
    e := groomio_private.staff_entry(a, d ->> 'entry', case when a.role = 'barber' then 'serve' else 'queue' end);
    update groomio_private.queue_entries set style_alert = false where id = e.id and style_alert;
    return jsonb_build_object('ok', true);

  -- Barber service ------------------------------------------------------------------------
  when 'start' then
    if a.role <> 'barber' then raise exception 'not_allowed'; end if;
    e := groomio_private.staff_entry(a, d ->> 'entry', 'serve');
    perform groomio_private.engine_start(e.id, a.id, a.name);
    return groomio_private.staff_entry_json(e.id);

  when 'propose' then
    e := groomio_private.staff_entry(a, d ->> 'entry', 'serve');
    if e.status <> 'in_service' or e.barber_id <> a.id then raise exception 'not_your_customer'; end if;
    begin amt := (d ->> 'amount')::numeric; exception when others then raise exception 'invalid_amount'; end;
    if amt is null or amt <= 0 then raise exception 'invalid_amount'; end if;
    nm := nullif(btrim(coalesce(d ->> 'note', '')), '');
    if e.agreed_price is not null and nm is null then raise exception 'reason_required'; end if;
    if nm is not null and char_length(nm) > 80 then raise exception 'invalid_request'; end if;
    perform groomio_private.engine_propose(e.id, round(amt), coalesce(nm,
      case when (d ->> 'inPerson')::boolean then 'Agreed in person' else 'Proposed to customer' end), a.name);
    if coalesce((d ->> 'inPerson')::boolean, false) then
      perform groomio_private.engine_agree(e.id, a.name);
    end if;
    return groomio_private.staff_entry_json(e.id);

  when 'complete' then
    e := groomio_private.staff_entry(a, d ->> 'entry', case when a.role = 'barber' then 'serve' else 'cancel' end);
    if a.role = 'barber' and e.barber_id <> a.id then raise exception 'not_your_customer'; end if;
    begin amt := (d ->> 'collected')::numeric; exception when others then raise exception 'invalid_amount'; end;
    perform groomio_private.engine_complete(e.id, amt, nullif(d ->> 'method', ''), d ->> 'notes', a.name);
    return groomio_private.staff_entry_json(e.id);

  when 'cancel_service' then
    e := groomio_private.staff_entry(a, d ->> 'entry', case when a.role = 'barber' then 'serve' else 'cancel' end);
    if e.status <> 'in_service' then raise exception 'invalid_transition'; end if;
    if a.role = 'barber' and e.barber_id <> a.id then raise exception 'not_your_customer'; end if;
    perform groomio_private.engine_cancel(e.id, coalesce((d ->> 'requeue')::boolean, false), a.name);
    return groomio_private.staff_entry_json(e.id);

  -- Availability --------------------------------------------------------------------------
  when 'set_status' then
    st := case d ->> 'status' when 'available' then 'available' when 'break' then 'break' when 'off' then 'offline' end;
    if st is null then raise exception 'invalid_request'; end if;
    select * into t from groomio_private.staff where id = coalesce(groomio_private.as_uuid(d ->> 'barber'), a.id) and active for update;
    if not found then raise exception 'not_found'; end if;
    if t.id <> a.id and not (groomio_private.staff_can(a, 'team') and t.branch_id in (select groomio_private.staff_branches(a))) then
      raise exception 'not_allowed';
    end if;
    if t.role <> 'barber' then raise exception 'invalid_request'; end if;
    if st <> 'available' and exists (select 1 from groomio_private.queue_entries q where q.barber_id = t.id and q.status = 'in_service') then
      raise exception 'barber_busy';
    end if;
    update groomio_private.staff set status = st where id = t.id;
    return groomio_private.staff_member_json((select x from groomio_private.staff x where x.id = t.id));

  -- Owner setup ---------------------------------------------------------------------------
  when 'staff_list' then
    if a.role <> 'owner' then raise exception 'not_allowed'; end if;
    return groomio_private.owner_staff_json(a);

  when 'save_staff' then
    if a.role <> 'owner' then raise exception 'not_allowed'; end if;
    nm := btrim(coalesce(d ->> 'name', ''));
    if char_length(nm) not between 2 and 40 then raise exception 'invalid_name'; end if;
    if d ->> 'role' not in ('manager', 'receptionist', 'barber') then raise exception 'invalid_request'; end if;
    st := case d ->> 'status' when 'break' then 'break' when 'off' then 'offline' else 'available' end;
    if nullif(btrim(coalesce(d ->> 'email', '')), '') is not null
       and lower(btrim(d ->> 'email')) !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'invalid_email'; end if;
    if char_length(coalesce(d ->> 'specialty', '')) > 50 then raise exception 'invalid_request'; end if;
    if groomio_private.as_uuid(d ->> 'id') is null then
      b := groomio_private.staff_branch(a, d ->> 'branch', 'team');
      insert into groomio_private.staff (business_id, branch_id, name, role, specialty, status, email)
      values (a.business_id, b.id, nm, d ->> 'role', btrim(coalesce(d ->> 'specialty', '')), st,
        nullif(lower(btrim(coalesce(d ->> 'email', ''))), ''));
    else
      select * into t from groomio_private.staff
      where id = groomio_private.as_uuid(d ->> 'id') and business_id = a.business_id and active and role <> 'owner' for update;
      if not found then raise exception 'not_found'; end if;
      if st <> 'available' and exists (select 1 from groomio_private.queue_entries q where q.barber_id = t.id and q.status = 'in_service') then
        raise exception 'barber_busy';
      end if;
      if t.role = 'barber' and d ->> 'role' <> 'barber'
         and exists (select 1 from groomio_private.queue_entries q where q.barber_id = t.id and groomio_private.is_active(q.status)) then
        raise exception 'has_customers';
      end if;
      update groomio_private.staff set name = nm, role = d ->> 'role', specialty = btrim(coalesce(d ->> 'specialty', '')), status = st,
        email = case when t.user_id is null then nullif(lower(btrim(coalesce(d ->> 'email', ''))), '') else email end
      where id = t.id;
    end if;
    return groomio_private.owner_staff_json(a);

  when 'remove_staff' then
    if a.role <> 'owner' then raise exception 'not_allowed'; end if;
    select * into t from groomio_private.staff
    where id = groomio_private.as_uuid(d ->> 'id') and business_id = a.business_id and active and role <> 'owner' for update;
    if not found then raise exception 'not_found'; end if;
    if exists (select 1 from groomio_private.queue_entries q where q.barber_id = t.id and q.status = 'in_service') then raise exception 'barber_busy'; end if;
    update groomio_private.queue_entries set barber_id = null
    where barber_id = t.id and status in ('not_arrived', 'arrived', 'waiting');
    update groomio_private.staff set active = false, status = 'offline', user_id = null where id = t.id;
    return groomio_private.owner_staff_json(a);

  when 'transfer' then
    if a.role <> 'owner' then raise exception 'not_allowed'; end if;
    select * into t from groomio_private.staff
    where id = groomio_private.as_uuid(d ->> 'id') and business_id = a.business_id and active and role <> 'owner' for update;
    if not found then raise exception 'not_found'; end if;
    b := groomio_private.staff_branch(a, d ->> 'branch', 'team');
    if b.id = t.branch_id then raise exception 'invalid_request'; end if;
    if exists (select 1 from groomio_private.queue_entries q where q.barber_id = t.id and q.status = 'in_service') then
      raise exception 'barber_busy';
    end if;
    -- Waiting customers return to "any barber"; completed services and sales keep their branch.
    update groomio_private.queue_entries set barber_id = null
    where barber_id = t.id and status in ('not_arrived', 'arrived', 'waiting');
    update groomio_private.staff set branch_id = b.id where id = t.id;
    return groomio_private.owner_staff_json(a);

  when 'update_branch' then
    if a.role <> 'owner' then raise exception 'not_allowed'; end if;
    b := groomio_private.staff_branch(a, d ->> 'branch', 'team');
    if char_length(btrim(coalesce(d ->> 'address', ''))) not between 4 and 160 then raise exception 'invalid_address'; end if;
    if coalesce(d ->> 'phone', '') !~ '^\+?[0-9 ]{7,20}$' then raise exception 'invalid_phone'; end if;
    if coalesce(d ->> 'latePolicy', '') not in ('expire', 'moveback') then raise exception 'invalid_request'; end if;
    begin
      update groomio_private.branches set address = btrim(d ->> 'address'), phone = btrim(d ->> 'phone'),
        opens_at = (d ->> 'opensAt')::time, closes_at = (d ->> 'closesAt')::time,
        arrival_window_minutes = (d ->> 'window')::integer, accepting = coalesce((d ->> 'accepting')::boolean, true),
        late_policy = d ->> 'latePolicy'
      where id = b.id;
    exception when check_violation or invalid_datetime_format or invalid_text_representation or datetime_field_overflow then
      raise exception 'invalid_hours';
    end;
    -- A moved map pin (optional when only the hours change).
    if d ? 'latitude' or d ? 'longitude' then
      pt := groomio_private.json_point(d);
      update groomio_private.branches set latitude = pt.lat, longitude = pt.lng, map_url = groomio_private.point_map_url(pt.lat, pt.lng)
      where id = b.id;
    end if;
    return groomio_private.branch_json((select x from groomio_private.branches x where x.id = b.id));

  when 'add_branch' then
    if a.role <> 'owner' then raise exception 'not_allowed'; end if;
    nm := btrim(coalesce(d ->> 'name', ''));
    if char_length(nm) not between 2 and 40 then raise exception 'invalid_name'; end if;
    if char_length(btrim(coalesce(d ->> 'address', ''))) not between 4 and 160 then raise exception 'invalid_address'; end if;
    if coalesce(d ->> 'phone', '') !~ '^\+?[0-9 ]{7,20}$' then raise exception 'invalid_phone'; end if;
    pt := groomio_private.json_point(d);
    new_slug := left(trim(both '-' from regexp_replace(lower(replace((select z.name from groomio_private.businesses z where z.id = a.business_id) || ' ' || nm, '''', '')),
      '[^a-z0-9]+', '-', 'g')), 52);
    n := 1;
    while exists (select 1 from groomio_private.branches x where x.slug = new_slug || case when n = 1 then '' else '-' || n end) loop n := n + 1; end loop;
    if n > 1 then new_slug := new_slug || '-' || n; end if;
    begin
      insert into groomio_private.branches (business_id, slug, name, area, address, phone, latitude, longitude, map_url, opens_at, closes_at, status, hue)
      values (a.business_id, new_slug, case when nm ~* 'branch$' then nm else nm || ' Branch' end, regexp_replace(nm, '\s+Branch$', '', 'i'),
        btrim(d ->> 'address'), btrim(d ->> 'phone'), pt.lat, pt.lng, groomio_private.point_map_url(pt.lat, pt.lng), coalesce((d ->> 'opensAt')::time, '09:00'), coalesce((d ->> 'closesAt')::time, '20:00'),
        'active', (select coalesce(max(x.hue), 174) from groomio_private.branches x where x.business_id = a.business_id))
      returning * into b;
    exception when check_violation or invalid_datetime_format or datetime_field_overflow then
      raise exception 'invalid_hours';
    end;
    -- The owner's first salon starts with the standard service menu; later salons copy the first one.
    if not exists (select 1 from groomio_private.services v where v.business_id = a.business_id) then
      perform groomio_private.seed_services(a.business_id);
    end if;
    sid := (select x.id from groomio_private.branches x where x.business_id = a.business_id and x.id <> b.id order by x.created_at limit 1);
    if sid is not null then
      insert into groomio_private.branch_services (branch_id, service_id, starting_price, enabled)
      select b.id, bs.service_id, bs.starting_price, bs.enabled from groomio_private.branch_services bs where bs.branch_id = sid;
    else
      insert into groomio_private.branch_services (branch_id, service_id, starting_price, enabled)
      select b.id, v.id, coalesce(c.price, 0), coalesce(c.price, 0) > 0 and coalesce(c.enabled, false)
      from groomio_private.services v left join groomio_private.default_services() c on c.code = v.code
      where v.business_id = a.business_id and v.active;
    end if;
    return groomio_private.branch_json(b);

  when 'services' then
    if a.role <> 'owner' then raise exception 'not_allowed'; end if;
    return groomio_private.owner_services_json(a);

  when 'save_service' then
    if a.role <> 'owner' then raise exception 'not_allowed'; end if;
    nm := btrim(coalesce(d ->> 'name', ''));
    if char_length(nm) not between 2 and 40 then raise exception 'invalid_name'; end if;
    begin n := (d ->> 'minutes')::integer; exception when others then raise exception 'invalid_request'; end;
    if n is null or n not between 5 and 240 then raise exception 'invalid_minutes'; end if;
    if groomio_private.as_uuid(d ->> 'id') is null then
      begin amt := (d ->> 'price')::numeric; exception when others then raise exception 'invalid_amount'; end;
      if amt is null or amt < 0 or amt > 1000000 then raise exception 'invalid_amount'; end if;
      begin
        insert into groomio_private.services (business_id, name, default_minutes, sort)
        values (a.business_id, nm, n, 200) returning id into sid;
      exception when unique_violation then raise exception 'service_exists';
      end;
      insert into groomio_private.branch_services (branch_id, service_id, starting_price)
      select x.id, sid, round(amt) from groomio_private.branches x where x.business_id = a.business_id;
    else
      begin
        update groomio_private.services set name = nm, default_minutes = n
        where id = groomio_private.as_uuid(d ->> 'id') and business_id = a.business_id and active;
      exception when unique_violation then raise exception 'service_exists';
      end;
      if not found then raise exception 'not_found'; end if;
    end if;
    return groomio_private.owner_services_json(a);

  when 'set_price' then
    if a.role <> 'owner' then raise exception 'not_allowed'; end if;
    b := groomio_private.staff_branch(a, d ->> 'branch', 'team');
    begin amt := (d ->> 'price')::numeric; exception when others then raise exception 'invalid_amount'; end;
    if amt is null or amt < 0 or amt > 1000000 then raise exception 'invalid_amount'; end if;
    update groomio_private.branch_services set starting_price = round(amt)
    where branch_id = b.id and service_id = groomio_private.as_uuid(d ->> 'service');
    if not found then raise exception 'not_found'; end if;
    return groomio_private.owner_services_json(a);

  when 'toggle_service' then
    if a.role <> 'owner' then raise exception 'not_allowed'; end if;
    b := groomio_private.staff_branch(a, d ->> 'branch', 'team');
    update groomio_private.branch_services set enabled = not enabled
    where branch_id = b.id and service_id = groomio_private.as_uuid(d ->> 'service');
    if not found then raise exception 'not_found'; end if;
    return groomio_private.owner_services_json(a);

  when 'add_service_to_branch' then
    if a.role <> 'owner' then raise exception 'not_allowed'; end if;
    b := groomio_private.staff_branch(a, d ->> 'branch', 'team');
    insert into groomio_private.branch_services (branch_id, service_id, starting_price)
    select b.id, v.id, coalesce((select min(bs.starting_price) from groomio_private.branch_services bs where bs.service_id = v.id), 0)
    from groomio_private.services v
    where v.id = groomio_private.as_uuid(d ->> 'service') and v.business_id = a.business_id and v.active
    on conflict (branch_id, service_id) do nothing;
    if not found then raise exception 'not_found'; end if;
    return groomio_private.owner_services_json(a);

  else
    raise exception 'invalid_request';
  end case;
end;
$$;

revoke all on function public.groomio_staff(text, jsonb) from public, anon;
grant execute on function public.groomio_staff(text, jsonb) to authenticated;
revoke all on all functions in schema groomio_private from public, anon, authenticated;
