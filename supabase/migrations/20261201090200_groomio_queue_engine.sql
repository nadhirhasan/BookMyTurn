-- Groomio v2, step 3: queue engine.
-- Private functions that own every queue status transition. Customer and staff APIs call
-- these after checking who the caller is; nothing else writes queue state.
-- Permitted transitions:
--   not_arrived -> arrived (code verified) | expired | cancelled | absent
--   arrived/waiting -> in_service | cancelled | absent
--   in_service -> completed | cancelled | arrived/waiting (returned to queue)
--   expired/absent -> not_arrived/waiting (reinstated by staff)
-- completed and cancelled are final.

create or replace function groomio_private.entry_locked(p_entry uuid) returns groomio_private.queue_entries
language plpgsql security definer set search_path = '' as $$
declare e groomio_private.queue_entries;
begin
  select * into e from groomio_private.queue_entries where id = p_entry for update;
  if not found then raise exception 'not_found'; end if;
  return e;
end;
$$;

create or replace function groomio_private.engine_join(
  p_branch uuid, p_service uuid, p_barber uuid, p_style text, p_notes text, p_name text,
  p_user uuid, p_type text, p_actor text
) returns table (entry_id uuid, queue_key text)
language plpgsql security definer set search_path = '' as $$
declare
  b groomio_private.branches;
  s record;
  k text;
  n integer;
  d date;
  e_id uuid;
  ahead integer;
begin
  if p_type not in ('remote', 'walkin', 'appointment') then raise exception 'invalid_request'; end if;
  select * into b from groomio_private.branches where id = p_branch for update;
  if not found or b.status <> 'active' then raise exception 'branch_unavailable'; end if;
  if p_type = 'remote' and not groomio_private.branch_is_open(b) then raise exception 'branch_closed'; end if;

  select v.id, v.name, v.default_minutes, bs.starting_price into s
  from groomio_private.branch_services bs join groomio_private.services v on v.id = bs.service_id
  where bs.branch_id = b.id and bs.service_id = p_service and bs.enabled and v.active;
  if not found then raise exception 'service_unavailable'; end if;

  if p_barber is not null and not exists (
    select 1 from groomio_private.staff t where t.id = p_barber and t.branch_id = b.id and t.role = 'barber'
      and t.active and t.status in ('available', 'break')
  ) then raise exception 'barber_unavailable'; end if;

  if p_style is not null and not exists (select 1 from groomio_private.hairstyles h where h.id = p_style and h.active) then
    raise exception 'style_unavailable';
  end if;

  if p_user is not null and p_type = 'remote' and exists (
    select 1 from groomio_private.queue_entries q
    where q.customer_user_id = p_user and q.status in ('not_arrived', 'arrived', 'waiting', 'in_service')
  ) then raise exception 'already_in_queue'; end if;

  if (select count(*) from groomio_private.queue_entries q
      where q.branch_id = b.id and q.status in ('not_arrived', 'arrived', 'waiting', 'in_service')) >= 200 then
    raise exception 'queue_full';
  end if;

  d := (now() at time zone b.timezone)::date;
  select coalesce(max(q.token_number), 0) + 1 into n from groomio_private.queue_entries q
  where q.branch_id = b.id and q.service_day = d;
  select count(*)::integer into ahead from groomio_private.queue_entries q
  where q.branch_id = b.id and q.status in ('not_arrived', 'arrived', 'waiting', 'in_service');

  loop
    k := groomio_private.new_queue_key();
    exit when not exists (select 1 from groomio_private.queue_entries q where q.access_key_hash = groomio_private.key_hash(k));
  end loop;

  insert into groomio_private.queue_entries (
    branch_id, service_day, token_number, entry_type, status, customer_user_id, access_key_hash,
    customer_name, service_id, service_name, starting_price, service_minutes, preferred_barber_id, barber_id,
    hairstyle_id, notes, ahead_at_join, arrival_deadline, arrived_at
  ) values (
    b.id, d, n, p_type, case when p_type = 'remote' then 'not_arrived' else 'waiting' end, p_user,
    groomio_private.key_hash(k), left(btrim(p_name), 40), s.id, s.name, s.starting_price, s.default_minutes,
    p_barber, p_barber, p_style, left(btrim(coalesce(p_notes, '')), 160), ahead,
    case when p_type = 'remote' then now() + make_interval(mins => b.arrival_window_minutes) end,
    case when p_type = 'remote' then null else now() end
  ) returning id into e_id;

  if p_type = 'remote' then
    perform groomio_private.issue_arrival_code(e_id);
  end if;
  perform groomio_private.log_event(e_id, 'joined', p_actor, p_type,
    null, case when p_type = 'remote' then 'not_arrived' else 'waiting' end, s.starting_price);
  perform groomio_private.notify(e_id, 'You joined ' || groomio_private.salon_name(b.id) || '. Your queue code is '
    || 'UN' || lpad(n::text, 3, '0') || '.', 'join');
  entry_id := e_id;
  queue_key := k;
  return next;
end;
$$;

-- Staff enter the customer's code. Returns {ok, entry, reason, left}; failures are recorded
-- (and count towards the branch lockout) without raising, so the counters are kept.
create or replace function groomio_private.engine_verify(p_branch uuid, p_code text, p_target uuid, p_actor text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  b groomio_private.branches;
  e groomio_private.queue_entries;
  code text := btrim(coalesce(p_code, ''));
begin
  perform groomio_private.process_expiry();
  select * into b from groomio_private.branches where id = p_branch for update;
  if not found then raise exception 'not_found'; end if;
  if b.verify_locked_until > now() then
    insert into groomio_private.verify_attempts (branch_id, actor_user_id, success, reason) values (b.id, auth.uid(), false, 'locked');
    return jsonb_build_object('ok', false, 'reason', 'locked',
      'minutes', ceil(extract(epoch from b.verify_locked_until - now()) / 60)::integer);
  end if;
  if code !~ '^[0-9]{6}$' then
    return jsonb_build_object('ok', false, 'reason', 'format');
  end if;

  select * into e from groomio_private.queue_entries q
  where q.branch_id = b.id and q.arrival_code_hash = groomio_private.arrival_code_hash(b.id, code)
    and q.status = 'not_arrived' and q.arrival_deadline > now()
  for update;

  if not found or (p_target is not null and e.id <> p_target) then
    if b.verify_failures + 1 >= 5 then
      update groomio_private.branches set verify_failures = 0, verify_locked_until = now() + interval '5 minutes' where id = b.id;
      insert into groomio_private.verify_attempts (branch_id, actor_user_id, success, reason) values (b.id, auth.uid(), false, 'mismatch_locked');
      return jsonb_build_object('ok', false, 'reason', 'locked_now', 'minutes', 5);
    end if;
    update groomio_private.branches set verify_failures = verify_failures + 1 where id = b.id;
    insert into groomio_private.verify_attempts (branch_id, actor_user_id, success, reason) values (b.id, auth.uid(), false, 'mismatch');
    return jsonb_build_object('ok', false, 'reason', 'mismatch', 'left', 5 - (b.verify_failures + 1));
  end if;

  update groomio_private.branches set verify_failures = 0 where id = b.id;
  update groomio_private.queue_entries
  set status = 'arrived', arrived_at = now(), arrival_code_hash = null, arrival_deadline = null
  where id = e.id;
  insert into groomio_private.verify_attempts (branch_id, actor_user_id, entry_id, success, reason) values (b.id, auth.uid(), e.id, true, 'verified');
  perform groomio_private.log_event(e.id, 'verify', p_actor, 'Arrival verified', 'not_arrived', 'arrived');
  perform groomio_private.notify(e.id, 'Your arrival at ' || groomio_private.salon_name(b.id) || ' is verified.', 'info');
  return jsonb_build_object('ok', true, 'entry', e.id, 'token', e.token, 'name', e.customer_name);
end;
$$;

create or replace function groomio_private.engine_start(p_entry uuid, p_barber uuid, p_actor text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  e groomio_private.queue_entries := groomio_private.entry_locked(p_entry);
  t groomio_private.staff;
begin
  if e.status = 'not_arrived' then raise exception 'not_arrived'; end if;
  if e.status not in ('arrived', 'waiting') then raise exception 'invalid_transition'; end if;
  select * into t from groomio_private.staff where id = p_barber for update;
  if not found or t.branch_id <> e.branch_id or t.role <> 'barber' or not t.active then raise exception 'barber_unavailable'; end if;
  if t.status <> 'available' then raise exception 'barber_unavailable'; end if;
  if exists (select 1 from groomio_private.queue_entries q where q.barber_id = t.id and q.status = 'in_service') then
    raise exception 'barber_busy';
  end if;
  update groomio_private.queue_entries
  set status = 'in_service', barber_id = t.id, started_at = now(),
      price_status = case when price_status = 'agreed' then 'agreed' else null end,
      proposed_price = case when price_status = 'agreed' then proposed_price end,
      agreed_price = case when price_status = 'agreed' then agreed_price end
  where id = e.id;
  perform groomio_private.log_event(e.id, 'status', p_actor, 'Service started', e.status, 'in_service');
  perform groomio_private.notify(e.id, t.name || ' has started your service. Please confirm the price with your barber.', 'turn');
end;
$$;

create or replace function groomio_private.engine_propose(p_entry uuid, p_amount numeric, p_note text, p_actor text)
returns void language plpgsql security definer set search_path = '' as $$
declare e groomio_private.queue_entries := groomio_private.entry_locked(p_entry);
begin
  if e.status not in ('arrived', 'waiting', 'in_service') then raise exception 'invalid_transition'; end if;
  if p_amount is null or p_amount < 0 or p_amount > 1000000 or p_amount <> round(p_amount, 2) then raise exception 'invalid_amount'; end if;
  update groomio_private.queue_entries set proposed_price = p_amount, price_status = 'proposed' where id = e.id;
  perform groomio_private.log_event(e.id, 'price', p_actor,
    coalesce(nullif(btrim(p_note), ''), case when e.agreed_price is null then 'Proposed to customer' else 'Revised price proposed' end),
    null, null, p_amount);
  perform groomio_private.notify(e.id, 'Your barber proposed LKR ' || to_char(p_amount, 'FM999,999,990') || ' for '
    || e.service_name || '. Please confirm.', 'price');
end;
$$;

create or replace function groomio_private.engine_agree(p_entry uuid, p_actor text)
returns void language plpgsql security definer set search_path = '' as $$
declare e groomio_private.queue_entries := groomio_private.entry_locked(p_entry);
begin
  if e.price_status = 'agreed' and e.agreed_price = e.proposed_price then return; end if;
  if e.price_status not in ('proposed', 'discuss') or e.proposed_price is null then raise exception 'no_price_proposed'; end if;
  if not groomio_private.is_active(e.status) then raise exception 'invalid_transition'; end if;
  update groomio_private.queue_entries set agreed_price = proposed_price, price_status = 'agreed' where id = e.id;
  perform groomio_private.log_event(e.id, 'price', p_actor, 'Agreed by customer'
    || case when p_actor = 'Customer' then '' else ' (recorded by ' || p_actor || ')' end, null, null, e.proposed_price);
end;
$$;

create or replace function groomio_private.engine_discuss(p_entry uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare e groomio_private.queue_entries := groomio_private.entry_locked(p_entry);
begin
  if e.price_status <> 'proposed' then raise exception 'no_price_proposed'; end if;
  update groomio_private.queue_entries set price_status = 'discuss' where id = e.id;
  perform groomio_private.log_event(e.id, 'price', 'Customer', 'Customer asked to discuss the price', null, null, 0);
end;
$$;

create or replace function groomio_private.engine_complete(
  p_entry uuid, p_collected numeric, p_method text, p_notes text, p_actor text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  e groomio_private.queue_entries := groomio_private.entry_locked(p_entry);
  z groomio_private.businesses;
  owed numeric(12,2);
  pay text;
begin
  if e.status = 'completed' then return; end if;  -- repeated request: nothing more to record
  if e.status <> 'in_service' then raise exception 'invalid_transition'; end if;
  if e.agreed_price is null then raise exception 'price_not_agreed'; end if;
  if p_collected is null or p_collected < 0 or p_collected > 1000000 or p_collected <> round(p_collected, 2) then
    raise exception 'invalid_amount';
  end if;
  if p_method is not null and p_method not in ('cash', 'card', 'transfer', 'other') then raise exception 'invalid_request'; end if;
  select z2.* into z from groomio_private.businesses z2 join groomio_private.branches b on b.business_id = z2.id where b.id = e.branch_id;
  owed := greatest(e.agreed_price - p_collected, 0);
  pay := case when owed = 0 then 'paid' when p_collected > 0 then 'partial' else 'unpaid' end;

  update groomio_private.queue_entries
  set status = 'completed', completed_at = now(), ended_at = now(), arrival_code_hash = null,
      collected_amount = p_collected, outstanding_amount = owed, payment_status = pay, payment_method = p_method,
      completion_notes = nullif(btrim(coalesce(p_notes, '')), ''), commission_amount = z.commission_per_service
  where id = e.id;
  insert into groomio_private.sales (entry_id, business_id, branch_id, barber_id, service_id, service_name, starting_price,
    agreed_price, collected_amount, outstanding_amount, payment_status, payment_method, sale_day)
  values (e.id, z.id, e.branch_id, e.barber_id, e.service_id, e.service_name, e.starting_price, e.agreed_price,
    p_collected, owed, pay, p_method, groomio_private.branch_day(e.branch_id))
  on conflict (entry_id) do nothing;
  insert into groomio_private.commission_records (entry_id, business_id, branch_id, amount, service_day)
  values (e.id, z.id, e.branch_id, z.commission_per_service, groomio_private.branch_day(e.branch_id))
  on conflict (entry_id) do nothing;
  perform groomio_private.log_event(e.id, 'status', p_actor, 'Service completed', 'in_service', 'completed', p_collected);
  perform groomio_private.notify(e.id, 'Your visit is complete. Final amount recorded: LKR ' || to_char(p_collected, 'FM999,999,990')
    || '. Tap to rate your visit.', 'done');
end;
$$;

-- Staff cancel an entry, or return an in-service customer to the queue.
create or replace function groomio_private.engine_cancel(p_entry uuid, p_requeue boolean, p_actor text)
returns void language plpgsql security definer set search_path = '' as $$
declare e groomio_private.queue_entries := groomio_private.entry_locked(p_entry);
begin
  if p_requeue then
    if e.status <> 'in_service' then raise exception 'invalid_transition'; end if;
    update groomio_private.queue_entries
    set status = case when entry_type = 'remote' then 'arrived' else 'waiting' end, started_at = null,
        price_status = null, proposed_price = null, agreed_price = null
    where id = e.id;
    perform groomio_private.log_event(e.id, 'status', p_actor, 'Service cancelled. Returned to queue.', 'in_service',
      case when e.entry_type = 'remote' then 'arrived' else 'waiting' end);
    perform groomio_private.notify(e.id, 'Your service was paused and you are back in the queue.', 'info');
    return;
  end if;
  if e.status = 'cancelled' then return; end if;
  if not groomio_private.is_active(e.status) then raise exception 'invalid_transition'; end if;
  update groomio_private.queue_entries set status = 'cancelled', arrival_code_hash = null, ended_at = now() where id = e.id;
  perform groomio_private.log_event(e.id, 'status', p_actor, 'Cancelled by the salon', e.status, 'cancelled');
  perform groomio_private.notify(e.id, 'Your queue entry was cancelled by the salon.', 'alert');
end;
$$;

create or replace function groomio_private.engine_absent(p_entry uuid, p_actor text)
returns void language plpgsql security definer set search_path = '' as $$
declare e groomio_private.queue_entries := groomio_private.entry_locked(p_entry);
begin
  if e.status not in ('not_arrived', 'arrived', 'waiting') then raise exception 'invalid_transition'; end if;
  update groomio_private.queue_entries set status = 'absent', arrival_code_hash = null, ended_at = now() where id = e.id;
  perform groomio_private.log_event(e.id, 'status', p_actor, 'Marked absent', e.status, 'absent');
  perform groomio_private.notify(e.id, 'The salon marked you absent. You can rejoin at the back of the queue.', 'alert');
end;
$$;

create or replace function groomio_private.engine_reinstate(p_entry uuid, p_actor text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  e groomio_private.queue_entries := groomio_private.entry_locked(p_entry);
  w integer;
begin
  if e.status not in ('expired', 'absent') then raise exception 'invalid_transition'; end if;
  select arrival_window_minutes into w from groomio_private.branches where id = e.branch_id;
  if e.entry_type = 'remote' and e.arrived_at is null then
    update groomio_private.queue_entries
    set status = 'not_arrived', late_moves = 1, position_at = now(), ended_at = null,
        arrival_deadline = now() + make_interval(mins => w)
    where id = e.id;
    perform groomio_private.issue_arrival_code(e.id);
    perform groomio_private.notify(e.id, 'The salon reinstated your place. Your new arrival code is ready and you have '
      || w || ' minutes.', 'turn');
  else
    update groomio_private.queue_entries
    set status = case when entry_type = 'remote' then 'arrived' else 'waiting' end, position_at = now(), ended_at = null
    where id = e.id;
    perform groomio_private.notify(e.id, 'The salon reinstated your place in the queue.', 'turn');
  end if;
  perform groomio_private.log_event(e.id, 'status', p_actor, 'Reinstated', e.status, 'reinstated');
end;
$$;

create or replace function groomio_private.engine_leave(p_entry uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare e groomio_private.queue_entries := groomio_private.entry_locked(p_entry);
begin
  if e.status = 'cancelled' then return; end if;
  if e.status = 'in_service' then raise exception 'service_started'; end if;
  if not groomio_private.is_active(e.status) then raise exception 'invalid_transition'; end if;
  update groomio_private.queue_entries set status = 'cancelled', arrival_code_hash = null, ended_at = now() where id = e.id;
  perform groomio_private.log_event(e.id, 'status', 'Customer', 'Customer left the queue', e.status, 'cancelled');
end;
$$;

create or replace function groomio_private.engine_set_style(p_entry uuid, p_style text, p_actor text)
returns void language plpgsql security definer set search_path = '' as $$
declare e groomio_private.queue_entries := groomio_private.entry_locked(p_entry);
begin
  if e.status not in ('not_arrived', 'arrived', 'waiting') then raise exception 'service_started'; end if;
  if p_style is not null and not exists (select 1 from groomio_private.hairstyles h where h.id = p_style and h.active) then
    raise exception 'style_unavailable';
  end if;
  if e.hairstyle_id is not distinct from p_style then return; end if;
  update groomio_private.queue_entries set hairstyle_id = p_style, style_alert = true where id = e.id;
  insert into groomio_private.queue_events (entry_id, kind, actor_user_id, actor_label, note, from_style, to_style)
  values (e.id, 'style', auth.uid(), p_actor, 'Hairstyle changed', e.hairstyle_id, p_style);
end;
$$;

revoke all on all functions in schema groomio_private from public, anon, authenticated;
