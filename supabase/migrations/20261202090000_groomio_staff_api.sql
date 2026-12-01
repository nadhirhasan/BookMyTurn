-- Groomio v2, step 5: public API for the Business app.
-- groomio_staff(action, data) handles every owner, manager, receptionist and barber action.
-- The caller must be signed in and hold an active staff record; every action checks the
-- caller's role and branch on the server (Final.md §4), then calls the queue engine.
--
-- Staff accounts: an owner adds a staff member with their email address. When someone
-- signed in with that confirmed email first opens the Business app, the record is linked to
-- their account. Nobody can attach themselves to a business any other way.
--
-- Roles (matching the approved prototype):
--   owner         everything in their own business, across all branches
--   manager       queue, arrivals, walk-ins, assignment, cancellation, barber availability
--   receptionist  queue, arrivals, walk-ins, assignment, cancellation
--   barber        own queue and service, walk-ins, arrivals, own availability

create unique index staff_email_idx on groomio_private.staff (business_id, lower(email))
  where email is not null and active;

-- Queue order uses the real clock time of each join, so two joins in one transaction keep
-- their order instead of tying on the transaction start time.
alter table groomio_private.queue_entries
  alter column joined_at set default clock_timestamp(),
  alter column position_at set default clock_timestamp();

-- Invitations ---------------------------------------------------------------------------

create or replace function groomio_private.staff_link() returns void
language plpgsql security definer set search_path = '' as $$
declare
  em text;
begin
  select lower(u.email) into em from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;
  if em is null then return; end if;
  update groomio_private.staff s set user_id = auth.uid()
  where s.user_id is null and s.active and lower(s.email) = em
    and not exists (select 1 from groomio_private.staff o where o.business_id = s.business_id and o.user_id = auth.uid());
  update groomio_private.businesses z set owner_user_id = auth.uid()
  where z.owner_user_id is null
    and exists (select 1 from groomio_private.staff s where s.business_id = z.id and s.user_id = auth.uid() and s.role = 'owner' and s.active);
end;
$$;

-- The acting staff record: the one the client names, else the caller's first (owners first).
create or replace function groomio_private.staff_actor(p_data jsonb) returns groomio_private.staff
language plpgsql stable security definer set search_path = '' as $$
declare
  a groomio_private.staff;
  want uuid := groomio_private.as_uuid(p_data ->> 'staff');
begin
  if auth.uid() is null then raise exception 'sign_in_required'; end if;
  select s.* into a from groomio_private.staff s
  join groomio_private.businesses z on z.id = s.business_id
  where s.user_id = auth.uid() and s.active and z.status in ('active', 'pending')
    and (want is null or s.id = want)
  order by (s.role = 'owner') desc, s.created_at
  limit 1;
  if not found then raise exception 'not_staff'; end if;
  return a;
end;
$$;

create or replace function groomio_private.staff_can(a groomio_private.staff, p_perm text) returns boolean
language sql immutable set search_path = '' as $$
  select a.role = 'owner' or p_perm = any (case a.role
    when 'manager' then array['queue', 'arrive', 'walkin', 'assign', 'cancel', 'absent', 'team', 'overview']
    when 'receptionist' then array['queue', 'arrive', 'walkin', 'assign', 'cancel', 'absent']
    when 'barber' then array['serve', 'walkin', 'arrive', 'absent']
    else array[]::text[] end);
$$;

-- Branches the actor may see: every branch of the owner's business, otherwise their own.
create or replace function groomio_private.staff_branches(a groomio_private.staff) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select b.id from groomio_private.branches b
  where (a.role = 'owner' and b.business_id = a.business_id) or (a.role <> 'owner' and b.id = a.branch_id);
$$;

create or replace function groomio_private.staff_branch(a groomio_private.staff, p_branch text, p_perm text)
returns groomio_private.branches language plpgsql stable security definer set search_path = '' as $$
declare b groomio_private.branches;
begin
  if not groomio_private.staff_can(a, p_perm) then raise exception 'not_allowed'; end if;
  select * into b from groomio_private.branches
  where id = groomio_private.as_uuid(p_branch) and id in (select groomio_private.staff_branches(a));
  if not found then raise exception 'not_found'; end if;
  return b;
end;
$$;

-- A queue entry in the actor's branches. Barbers act only on their own or unassigned entries.
create or replace function groomio_private.staff_entry(a groomio_private.staff, p_entry text, p_perm text)
returns groomio_private.queue_entries language plpgsql stable security definer set search_path = '' as $$
declare e groomio_private.queue_entries;
begin
  if not groomio_private.staff_can(a, p_perm) then raise exception 'not_allowed'; end if;
  select * into e from groomio_private.queue_entries
  where id = groomio_private.as_uuid(p_entry) and branch_id in (select groomio_private.staff_branches(a));
  if not found then raise exception 'not_found'; end if;
  if a.role = 'barber' and e.barber_id is not null and e.barber_id <> a.id then raise exception 'not_your_customer'; end if;
  return e;
end;
$$;

-- Views ---------------------------------------------------------------------------------

create or replace function groomio_private.staff_status_name(p text) returns text
language sql immutable set search_path = '' as $$
  select case p when 'offline' then 'off' when 'unavailable' then 'off' else p end;
$$;

create or replace function groomio_private.branch_json(b groomio_private.branches) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'slug', b.slug, 'name', b.name, 'short', regexp_replace(b.name, '\s+Branch$', ''),
    'salon', groomio_private.salon_name(b.id), 'area', b.area, 'address', b.address, 'phone', b.phone, 'status', b.status,
    'accepting', b.accepting, 'open', groomio_private.branch_is_open(b),
    'opensAt', to_char(b.opens_at, 'HH24:MI'), 'closesAt', to_char(b.closes_at, 'HH24:MI'),
    'window', b.arrival_window_minutes, 'latePolicy', b.late_policy,
    'verifyLockedMinutes', case when b.verify_locked_until > now()
      then ceil(extract(epoch from b.verify_locked_until - now()) / 60)::integer else 0 end,
    'services', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'price', bs.starting_price) order by v.sort, v.name)
      from groomio_private.branch_services bs join groomio_private.services v on v.id = bs.service_id
      where bs.branch_id = b.id and bs.enabled and v.active), '[]'::jsonb));
$$;

create or replace function groomio_private.staff_member_json(t groomio_private.staff) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'name', t.name, 'role', t.role, 'specialty', t.specialty,
    'status', groomio_private.staff_status_name(t.status), 'branchId', t.branch_id,
    'current', (select jsonb_build_object('id', q.id, 'token', q.token, 'name', q.customer_name)
      from groomio_private.queue_entries q where q.barber_id = t.id and q.status = 'in_service' limit 1));
$$;

create or replace function groomio_private.staff_entry_json(p_entry uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', e.id, 'token', e.token, 'name', e.customer_name, 'type', e.entry_type, 'status', e.status,
    'branchId', e.branch_id, 'arrived', e.arrived_at is not null or e.entry_type <> 'remote',
    'deadline', e.arrival_deadline, 'joinedAt', e.joined_at, 'positionAt', e.position_at, 'arrivedAt', e.arrived_at,
    'startedAt', e.started_at, 'endedAt', coalesce(e.completed_at, e.ended_at), 'lateMoves', e.late_moves,
    'service', jsonb_build_object('id', e.service_id, 'name', e.service_name, 'minutes', e.service_minutes),
    'barber', case when t.id is null then null else jsonb_build_object('id', t.id, 'name', t.name) end,
    'hairstyle', groomio_private.style_json(e.hairstyle_id), 'styleAlert', e.style_alert,
    'styleChange', (select jsonb_build_object('at', v.created_at,
        'from', (select h.name from groomio_private.hairstyles h where h.id = v.from_style),
        'to', (select h.name from groomio_private.hairstyles h where h.id = v.to_style))
      from groomio_private.queue_events v where v.entry_id = e.id and v.kind = 'style' order by v.id desc limit 1),
    'hasPhoto', exists (select 1 from groomio_private.queue_photos p where p.entry_id = e.id),
    'notes', e.notes, 'account', e.customer_user_id is not null,
    'price', jsonb_build_object('start', e.starting_price, 'proposed', e.proposed_price, 'agreed', e.agreed_price,
      'status', e.price_status, 'collected', e.collected_amount, 'outstanding', e.outstanding_amount,
      'payment', e.payment_status, 'method', e.payment_method),
    'priceLog', coalesce((select jsonb_agg(x.j order by x.id) from (
        select v.id, jsonb_build_object('at', v.created_at, 'by', v.actor_label, 'amount', v.amount, 'note', v.note) j
        from groomio_private.queue_events v where v.entry_id = e.id and v.kind = 'price' order by v.id desc limit 4) x), '[]'::jsonb))
  from groomio_private.queue_entries e
  left join groomio_private.staff t on t.id = e.barber_id
  where e.id = p_entry;
$$;

-- Everything the queue, team, assist and barber screens show, for the actor's branches.
create or replace function groomio_private.staff_board(a groomio_private.staff, p_branch text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  scope uuid[];
  pick uuid := groomio_private.as_uuid(p_branch);
begin
  select array_agg(x) into scope from groomio_private.staff_branches(a) x;
  if pick is not null and pick = any (scope) then scope := array[pick]; end if;
  return jsonb_build_object(
    'branches', coalesce((select jsonb_agg(groomio_private.branch_json(b) order by b.created_at, b.name)
      from groomio_private.branches b where b.id = any (scope)), '[]'::jsonb),
    'barbers', coalesce((select jsonb_agg(groomio_private.staff_member_json(t) order by t.created_at, t.name)
      from groomio_private.staff t where t.branch_id = any (scope) and t.role = 'barber' and t.active), '[]'::jsonb),
    'entries', coalesce((select jsonb_agg(groomio_private.staff_entry_json(e.id) order by e.position_at, e.id)
      from groomio_private.queue_entries e
      where e.branch_id = any (scope)
        and (groomio_private.is_active(e.status) or e.service_day = groomio_private.branch_day(e.branch_id))), '[]'::jsonb),
    'serverNow', now());
end;
$$;

create or replace function groomio_private.staff_me_json(a groomio_private.staff) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('staffId', a.id, 'role', a.role, 'name', a.name,
    'status', groomio_private.staff_status_name(a.status), 'specialty', a.specialty,
    'business', jsonb_build_object('id', z.id, 'name', z.name, 'status', z.status, 'demo', z.is_demo,
      'commission', z.commission_per_service),
    'branch', (select jsonb_build_object('id', b.id, 'name', b.name, 'short', regexp_replace(b.name, '\s+Branch$', ''))
      from groomio_private.branches b where b.id = a.branch_id),
    'memberships', (select coalesce(jsonb_agg(jsonb_build_object('staffId', s.id, 'role', s.role, 'business', y.name,
        'branch', (select b.name from groomio_private.branches b where b.id = s.branch_id)) order by (s.role = 'owner') desc, s.created_at), '[]'::jsonb)
      from groomio_private.staff s join groomio_private.businesses y on y.id = s.business_id
      where s.user_id = auth.uid() and s.active and y.status in ('active', 'pending')))
  from groomio_private.businesses z where z.id = a.business_id;
$$;

-- Daily figures for the owner dashboard and the manager's branch overview.
create or replace function groomio_private.staff_dashboard(a groomio_private.staff, p_branch text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  scope uuid[];
  pick uuid := groomio_private.as_uuid(p_branch);
  today date := (now() at time zone 'Asia/Colombo')::date;
begin
  select array_agg(x) into scope from groomio_private.staff_branches(a) x;
  if pick is not null and pick = any (scope) then scope := array[pick]; end if;
  return jsonb_build_object(
    'branches', coalesce((select jsonb_agg(jsonb_build_object(
        'id', b.id, 'name', b.name, 'short', regexp_replace(b.name, '\s+Branch$', ''),
        'customers', (select count(*) from groomio_private.queue_entries q where q.branch_id = b.id and q.service_day = groomio_private.branch_day(b.id) and q.status <> 'cancelled'),
        'remote', (select count(*) from groomio_private.queue_entries q where q.branch_id = b.id and q.service_day = groomio_private.branch_day(b.id) and q.status <> 'cancelled' and q.entry_type = 'remote'),
        'walkin', (select count(*) from groomio_private.queue_entries q where q.branch_id = b.id and q.service_day = groomio_private.branch_day(b.id) and q.status <> 'cancelled' and q.entry_type <> 'remote'),
        'waiting', (select count(*) from groomio_private.queue_entries q where q.branch_id = b.id and q.status in ('not_arrived', 'arrived', 'waiting')),
        'completed', (select count(*) from groomio_private.sales s where s.branch_id = b.id and s.sale_day = groomio_private.branch_day(b.id)),
        'salesToday', (select coalesce(sum(s.collected_amount), 0) from groomio_private.sales s where s.branch_id = b.id and s.sale_day = groomio_private.branch_day(b.id)),
        'salesMonth', (select coalesce(sum(s.collected_amount), 0) from groomio_private.sales s where s.branch_id = b.id
          and s.sale_day >= date_trunc('month', groomio_private.branch_day(b.id))::date),
        'activeBarbers', (select count(*) from groomio_private.staff t where t.branch_id = b.id and t.role = 'barber' and t.active and t.status in ('available', 'break')))
      order by b.created_at, b.name) from groomio_private.branches b where b.id = any (scope)), '[]'::jsonb),
    'week', (select jsonb_agg(jsonb_build_object('day', d::date, 'sales',
        (select coalesce(sum(s.collected_amount), 0) from groomio_private.sales s where s.branch_id = any (scope) and s.sale_day = d::date)) order by d)
      from generate_series(today - 6, today, interval '1 day') d),
    'live', coalesce((select jsonb_agg(x.j order by x.p, x.id) from (
        select e.position_at p, e.id, jsonb_build_object('id', e.id, 'token', e.token, 'name', e.customer_name, 'service', e.service_name, 'status', e.status) j
        from groomio_private.queue_entries e where e.branch_id = any (scope) and groomio_private.is_active(e.status)
        order by e.position_at, e.id limit 5) x), '[]'::jsonb));
end;
$$;

-- Owner setup views ---------------------------------------------------------------------

create or replace function groomio_private.owner_staff_json(a groomio_private.staff) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'role', t.role, 'specialty', t.specialty,
      'status', groomio_private.staff_status_name(t.status), 'branchId', t.branch_id, 'email', t.email,
      'linked', t.user_id is not null, 'self', t.id = a.id) order by t.created_at, t.name), '[]'::jsonb)
  from groomio_private.staff t where t.business_id = a.business_id and t.active and t.role <> 'owner';
$$;

create or replace function groomio_private.owner_services_json(a groomio_private.staff) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'minutes', v.default_minutes,
      'branches', coalesce((select jsonb_object_agg(bs.branch_id, jsonb_build_object('price', bs.starting_price, 'enabled', bs.enabled))
        from groomio_private.branch_services bs where bs.service_id = v.id), '{}'::jsonb)) order by v.sort, v.name), '[]'::jsonb)
  from groomio_private.services v where v.business_id = a.business_id and v.active;
$$;

-- The API -------------------------------------------------------------------------------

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
    return groomio_private.branch_json((select x from groomio_private.branches x where x.id = b.id));

  when 'add_branch' then
    if a.role <> 'owner' then raise exception 'not_allowed'; end if;
    nm := btrim(coalesce(d ->> 'name', ''));
    if char_length(nm) not between 2 and 40 then raise exception 'invalid_name'; end if;
    if char_length(btrim(coalesce(d ->> 'address', ''))) not between 4 and 160 then raise exception 'invalid_address'; end if;
    if coalesce(d ->> 'phone', '') !~ '^\+?[0-9 ]{7,20}$' then raise exception 'invalid_phone'; end if;
    new_slug := left(trim(both '-' from regexp_replace(lower(replace((select z.name from groomio_private.businesses z where z.id = a.business_id) || ' ' || nm, '''', '')),
      '[^a-z0-9]+', '-', 'g')), 52);
    n := 1;
    while exists (select 1 from groomio_private.branches x where x.slug = new_slug || case when n = 1 then '' else '-' || n end) loop n := n + 1; end loop;
    if n > 1 then new_slug := new_slug || '-' || n; end if;
    begin
      insert into groomio_private.branches (business_id, slug, name, area, address, phone, opens_at, closes_at, status, hue)
      values (a.business_id, new_slug, case when nm ~* 'branch$' then nm else nm || ' Branch' end, regexp_replace(nm, '\s+Branch$', '', 'i'),
        btrim(d ->> 'address'), btrim(d ->> 'phone'), coalesce((d ->> 'opensAt')::time, '09:00'), coalesce((d ->> 'closesAt')::time, '20:00'),
        'pending', (select coalesce(max(x.hue), 174) from groomio_private.branches x where x.business_id = a.business_id))
      returning * into b;
    exception when check_violation or invalid_datetime_format or datetime_field_overflow then
      raise exception 'invalid_hours';
    end;
    -- The new branch copies the first branch's service list and starting prices.
    insert into groomio_private.branch_services (branch_id, service_id, starting_price, enabled)
    select b.id, bs.service_id, bs.starting_price, bs.enabled from groomio_private.branch_services bs
    where bs.branch_id = (select x.id from groomio_private.branches x where x.business_id = a.business_id and x.id <> b.id order by x.created_at limit 1);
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
