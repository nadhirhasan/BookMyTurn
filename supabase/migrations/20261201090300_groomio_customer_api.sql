-- Groomio v2, step 4: public API for the Customer app.
-- groomio_salons / groomio_salon / groomio_hairstyles are public reads with no customer
-- data. groomio_customer handles every customer action. A queue entry is reachable only by
-- its signed-in owner or with its private queue key; the public UN token alone opens nothing.

create or replace function groomio_private.as_uuid(p text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then p::uuid end;
$$;

-- The entry, if the caller owns it or holds its private key.
create or replace function groomio_private.customer_entry(p_data jsonb) returns groomio_private.queue_entries
language plpgsql security definer set search_path = '' as $$
declare
  e groomio_private.queue_entries;
  k text := p_data ->> 'key';
begin
  select * into e from groomio_private.queue_entries q
  where q.id = groomio_private.as_uuid(p_data ->> 'id')
    and ((auth.uid() is not null and q.customer_user_id = auth.uid())
      or (k is not null and q.access_key_hash = groomio_private.key_hash(k)));
  if not found then raise exception 'not_found'; end if;
  return e;
end;
$$;

-- Entries this caller may read: their own, plus tickets the device holds keys for.
create or replace function groomio_private.device_entries(p_data jsonb) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select q.id from groomio_private.queue_entries q
  where auth.uid() is not null and q.customer_user_id = auth.uid()
  union
  select q.id from groomio_private.queue_entries q
  join (select t ->> 'id' as id, t ->> 'key' as k
        from jsonb_array_elements(case when jsonb_typeof(p_data -> 'tickets') = 'array' then p_data -> 'tickets' else '[]'::jsonb end) t
        limit 20) d on q.id = groomio_private.as_uuid(d.id)
  where q.access_key_hash = groomio_private.key_hash(d.k);
$$;

create or replace function groomio_private.style_json(p_style text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', h.id, 'name', h.name, 'category', c.name, 'thumb', h.thumb_path)
  from groomio_private.hairstyles h join groomio_private.hairstyle_categories c on c.id = h.category_id
  where h.id = p_style;
$$;

create or replace function groomio_private.ticket_json(p_entry uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  e groomio_private.queue_entries;
  b groomio_private.branches;
  live boolean;
begin
  select * into e from groomio_private.queue_entries where id = p_entry;
  select * into b from groomio_private.branches where id = e.branch_id;
  live := groomio_private.is_active(e.status);
  return jsonb_build_object(
    'id', e.id,
    'token', e.token,
    'status', e.status,
    'type', e.entry_type,
    'name', e.customer_name,
    'service', e.service_name,
    'serviceId', e.service_id,
    'barber', (select jsonb_build_object('id', t.id, 'name', t.name) from groomio_private.staff t where t.id = e.barber_id),
    'salon', jsonb_build_object('slug', b.slug, 'name', groomio_private.salon_name(b.id), 'branch', b.name,
      'address', b.address, 'phone', b.phone, 'mapUrl', b.map_url, 'latitude', b.latitude, 'longitude', b.longitude,
      'arrivalWindow', b.arrival_window_minutes),
    'joinedAt', e.joined_at,
    'deadline', case when e.status = 'not_arrived' then e.arrival_deadline end,
    'arrivedAt', e.arrived_at,
    'startedAt', e.started_at,
    'completedAt', e.completed_at,
    'ahead', case when e.status in ('not_arrived', 'arrived', 'waiting') then groomio_private.ahead_of(e.id) else 0 end,
    'aheadAtJoin', e.ahead_at_join,
    'lane', coalesce((
      select jsonb_agg(jsonb_build_object('label', case when o.id = e.id then 'You' else substr(o.token, 3) end,
        'me', o.id = e.id, 'serving', o.status = 'in_service') order by o.position_at, o.id)
      from groomio_private.queue_entries o
      where o.branch_id = e.branch_id and (o.id = e.id or (live and o.status in ('not_arrived', 'arrived', 'waiting', 'in_service')))
    ), '[]'::jsonb),
    'progress', case
      when e.status = 'in_service' then least(95, floor(extract(epoch from now() - e.started_at) / 60.0 / greatest(e.service_minutes, 1) * 100))::integer
      when e.status = 'completed' then 100 else 0 end,
    'price', jsonb_build_object('status', e.price_status, 'proposed', e.proposed_price, 'agreed', e.agreed_price,
      'collected', e.collected_amount, 'outstanding', e.outstanding_amount, 'paymentStatus', e.payment_status),
    'hairstyle', groomio_private.style_json(e.hairstyle_id),
    'styleChangedAt', (select max(v.created_at) from groomio_private.queue_events v where v.entry_id = e.id and v.kind = 'style'),
    'notes', e.notes,
    'hasPhoto', exists (select 1 from groomio_private.queue_photos p where p.entry_id = e.id),
    'code', case when e.status = 'not_arrived' and e.arrival_code_hash is not null
      then groomio_private.arrival_code(e.id, e.arrival_code_gen) end,
    'review', (select jsonb_build_object('rating', r.rating, 'comment', r.comment) from groomio_private.reviews r where r.entry_id = e.id),
    'serverNow', now()
  );
end;
$$;

create or replace function groomio_private.save_photo(p_entry uuid, p_photo jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  raw text := p_photo ->> 'data';
  bytes bytea;
begin
  if p_photo is null or jsonb_typeof(p_photo) <> 'object' then return; end if;
  if raw is null or length(raw) > 820000 then raise exception 'photo_too_large'; end if;
  begin
    bytes := decode(regexp_replace(raw, '^data:[^,]*,', ''), 'base64');
  exception when others then raise exception 'photo_invalid';
  end;
  if octet_length(bytes) > 600000 then raise exception 'photo_too_large'; end if;
  if octet_length(bytes) < 100 then raise exception 'photo_invalid'; end if;
  insert into groomio_private.queue_photos (entry_id, mime, data)
  values (p_entry, coalesce(p_photo ->> 'mime', 'image/jpeg'), bytes)
  on conflict (entry_id) do update set mime = excluded.mime, data = excluded.data, created_at = now();
exception when check_violation then raise exception 'photo_invalid';
end;
$$;

create or replace function groomio_private.visit_json(p_entry uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'token', e.token, 'service', e.service_name, 'salon', groomio_private.salon_name(e.branch_id),
    'salonSlug', b.slug, 'completedAt', e.completed_at, 'hairstyle', groomio_private.style_json(e.hairstyle_id),
    'agreed', e.agreed_price, 'collected', e.collected_amount, 'barber', coalesce(t.name, 'Any barber'),
    'review', (select jsonb_build_object('rating', r.rating) from groomio_private.reviews r where r.entry_id = e.id))
  from groomio_private.queue_entries e
  join groomio_private.branches b on b.id = e.branch_id
  left join groomio_private.staff t on t.id = e.barber_id
  where e.id = p_entry;
$$;

-- Public reads ----------------------------------------------------------------------------

create or replace function groomio_private.salon_card(b groomio_private.branches) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', b.id, 'slug', b.slug, 'name', groomio_private.salon_name(b.id), 'business', z.name, 'businessId', z.id,
    'branch', b.name, 'area', b.area, 'address', b.address, 'phone', b.phone, 'mapUrl', b.map_url,
    'latitude', b.latitude, 'longitude', b.longitude, 'hue', b.hue, 'photos', to_jsonb(b.photo_paths), 'logo', b.logo_path,
    'open', groomio_private.branch_is_open(b), 'opensAt', to_char(b.opens_at, 'HH24:MI'), 'closesAt', to_char(b.closes_at, 'HH24:MI'),
    'queue', (select count(*) from groomio_private.queue_entries q
      where q.branch_id = b.id and q.status in ('not_arrived', 'arrived', 'waiting', 'in_service')),
    'rating', (select round(avg(r.rating)::numeric, 1) from groomio_private.reviews r where r.branch_id = b.id and not r.hidden),
    'reviewCount', (select count(*) from groomio_private.reviews r where r.branch_id = b.id and not r.hidden),
    'services', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'code', v.code, 'name', v.name, 'icon', v.icon,
        'price', bs.starting_price) order by v.sort, v.name)
      from groomio_private.branch_services bs join groomio_private.services v on v.id = bs.service_id
      where bs.branch_id = b.id and bs.enabled and v.active), '[]'::jsonb))
  from groomio_private.businesses z where z.id = b.business_id;
$$;

create or replace function public.groomio_salons() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform groomio_private.process_expiry();
  return coalesce((
    select jsonb_agg(groomio_private.salon_card(b) order by z.name, b.name)
    from groomio_private.branches b join groomio_private.businesses z on z.id = b.business_id
    where b.status = 'active' and z.status = 'active'
  ), '[]'::jsonb);
end;
$$;

create or replace function public.groomio_salon(p_slug text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b groomio_private.branches;
begin
  perform groomio_private.process_expiry();
  select x.* into b from groomio_private.branches x join groomio_private.businesses z on z.id = x.business_id
  where x.slug = lower(btrim(coalesce(p_slug, ''))) and x.status = 'active' and z.status = 'active';
  if not found then raise exception 'not_found'; end if;
  return groomio_private.salon_card(b) || jsonb_build_object(
    'description', b.description,
    'arrivalWindow', b.arrival_window_minutes,
    'barbers', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'specialty', t.specialty,
        'status', case when t.status in ('available', 'break') then t.status else 'off' end,
        'rating', (select round(avg(r.rating)::numeric, 1) from groomio_private.reviews r where r.barber_id = t.id and not r.hidden))
        order by t.created_at, t.name)
      from groomio_private.staff t where t.branch_id = b.id and t.role = 'barber' and t.active), '[]'::jsonb),
    'reviewList', coalesce((select jsonb_agg(jsonb_build_object('name', r.reviewer_name, 'rating', r.rating,
        'comment', r.comment, 'at', r.created_at) order by r.created_at desc)
      from (select * from groomio_private.reviews r2 where r2.branch_id = b.id and not r2.hidden
            order by r2.created_at desc limit 6) r), '[]'::jsonb),
    'siblings', coalesce((select jsonb_agg(jsonb_build_object('slug', s.slug, 'branch', s.name) order by s.name)
      from groomio_private.branches s where s.business_id = b.business_id and s.id <> b.id and s.status = 'active'), '[]'::jsonb)
  );
end;
$$;

create or replace function public.groomio_hairstyles() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.sort, c.name)
      from groomio_private.hairstyle_categories c), '[]'::jsonb),
    'styles', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'category', h.category_id, 'name', h.name,
        'description', h.description, 'how', h.how_to_style, 'thumb', h.thumb_path,
        'images', coalesce((select jsonb_agg(jsonb_build_object('label', i.label, 'path', i.path) order by i.sort, i.id)
          from groomio_private.hairstyle_images i where i.hairstyle_id = h.id), '[]'::jsonb))
        order by c.sort, h.sort, h.name)
      from groomio_private.hairstyles h join groomio_private.hairstyle_categories c on c.id = h.category_id
      where h.active), '[]'::jsonb));
$$;

-- Customer actions ------------------------------------------------------------------------

create or replace function public.groomio_customer(p_action text, p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  d jsonb := coalesce(p_data, '{}'::jsonb);
  e groomio_private.queue_entries;
  b groomio_private.branches;
  j record;
  nm text;
  cur uuid;
  r jsonb;
  f groomio_private.reopen_failures;
  tok text;
  day date;
  t0 time;
  dur integer;
  slots jsonb;
  barbers integer;
begin
  if jsonb_typeof(d) <> 'object' then raise exception 'invalid_request'; end if;
  perform groomio_private.process_expiry();

  case p_action

  when 'state' then
    if d ? 'current' then
      select q.id into cur from groomio_private.queue_entries q
      where q.id = groomio_private.as_uuid(d -> 'current' ->> 'id')
        and ((uid is not null and q.customer_user_id = uid)
          or q.access_key_hash = groomio_private.key_hash(d -> 'current' ->> 'key'));
    end if;
    if cur is null and uid is not null then
      select q.id into cur from groomio_private.queue_entries q
      where q.customer_user_id = uid and q.status in ('not_arrived', 'arrived', 'waiting', 'in_service')
      order by q.joined_at desc limit 1;
    end if;
    return jsonb_build_object(
      'profile', (select jsonb_build_object('name', p.display_name, 'phone', p.phone, 'email', u.email)
        from groomio_private.profiles p join auth.users u on u.id = p.user_id where p.user_id = uid),
      'favourites', coalesce((select jsonb_agg(v.hairstyle_id order by v.created_at) from groomio_private.favourites v
        where uid is not null and v.user_id = uid), '[]'::jsonb),
      'unread', (select count(*) from groomio_private.notifications n
        where n.read_at is null and ((uid is not null and n.user_id = uid)
          or n.entry_id in (select groomio_private.device_entries(d)))),
      'current', case when cur is null then null else groomio_private.ticket_json(cur) end);

  when 'join' then
    select * into b from groomio_private.branches where slug = lower(btrim(coalesce(d ->> 'branch', '')));
    if not found then raise exception 'branch_unavailable'; end if;
    nm := nullif(btrim(coalesce(d ->> 'name', '')), '');
    if nm is null then
      nm := case when uid is null then 'Guest Customer'
        else coalesce(nullif((select p.display_name from groomio_private.profiles p where p.user_id = uid), ''), 'Customer') end;
    end if;
    select * into j from groomio_private.engine_join(b.id, groomio_private.as_uuid(d ->> 'service'),
      groomio_private.as_uuid(nullif(d ->> 'barber', 'any')), nullif(d ->> 'style', ''), d ->> 'notes', nm, uid, 'remote', 'Customer');
    if d ? 'photo' and jsonb_typeof(d -> 'photo') = 'object' then
      perform groomio_private.save_photo(j.entry_id, d -> 'photo');
    end if;
    return jsonb_build_object('key', j.queue_key, 'ticket', groomio_private.ticket_json(j.entry_id));

  when 'ticket' then
    e := groomio_private.customer_entry(d);
    return groomio_private.ticket_json(e.id);

  when 'reopen' then
    tok := upper(btrim(coalesce(d ->> 'token', '')));
    if tok !~ '^UN[0-9]{3,6}$' or coalesce(d ->> 'key', '') = '' then
      return jsonb_build_object('ok', false, 'reason', 'format');
    end if;
    select * into f from groomio_private.reopen_failures where token = tok for update;
    if f.locked_until > now() then
      return jsonb_build_object('ok', false, 'reason', 'locked', 'minutes', ceil(extract(epoch from f.locked_until - now()) / 60)::integer);
    end if;
    select * into e from groomio_private.queue_entries q
    where q.access_key_hash = groomio_private.key_hash(d ->> 'key') and q.token = tok
      and q.status in ('not_arrived', 'arrived', 'waiting', 'in_service');
    if not found then
      insert into groomio_private.reopen_failures (token, failures) values (tok, 1)
      on conflict (token) do update set
        failures = case when groomio_private.reopen_failures.failures + 1 >= 5 then 0 else groomio_private.reopen_failures.failures + 1 end,
        locked_until = case when groomio_private.reopen_failures.failures + 1 >= 5 then now() + interval '5 minutes'
          else groomio_private.reopen_failures.locked_until end;
      return jsonb_build_object('ok', false, 'reason', 'mismatch');
    end if;
    delete from groomio_private.reopen_failures where token = tok;
    return jsonb_build_object('ok', true, 'ticket', groomio_private.ticket_json(e.id));

  when 'leave' then
    e := groomio_private.customer_entry(d);
    perform groomio_private.engine_leave(e.id);
    return groomio_private.ticket_json(e.id);

  when 'rejoin' then
    e := groomio_private.customer_entry(d);
    if e.status not in ('expired', 'absent', 'cancelled') then raise exception 'invalid_transition'; end if;
    select slug into tok from groomio_private.branches where id = e.branch_id;
    select * into j from groomio_private.engine_join(e.branch_id, e.service_id, e.preferred_barber_id, e.hairstyle_id,
      e.notes, e.customer_name, e.customer_user_id, 'remote', 'Customer');
    insert into groomio_private.queue_photos (entry_id, mime, data)
    select j.entry_id, p.mime, p.data from groomio_private.queue_photos p where p.entry_id = e.id;
    return jsonb_build_object('key', j.queue_key, 'ticket', groomio_private.ticket_json(j.entry_id));

  when 'style' then
    e := groomio_private.customer_entry(d);
    perform groomio_private.engine_set_style(e.id, nullif(d ->> 'style', ''), 'Customer');
    return groomio_private.ticket_json(e.id);

  when 'agree' then
    e := groomio_private.customer_entry(d);
    if e.status <> 'in_service' and e.price_status is distinct from 'proposed' then raise exception 'no_price_proposed'; end if;
    perform groomio_private.engine_agree(e.id, 'Customer');
    return groomio_private.ticket_json(e.id);

  when 'discuss' then
    e := groomio_private.customer_entry(d);
    perform groomio_private.engine_discuss(e.id);
    return groomio_private.ticket_json(e.id);

  when 'photo' then
    e := groomio_private.customer_entry(d);
    if e.status not in ('not_arrived', 'arrived', 'waiting') then raise exception 'service_started'; end if;
    perform groomio_private.save_photo(e.id, d -> 'photo');
    return groomio_private.ticket_json(e.id);

  when 'get_photo' then
    e := groomio_private.customer_entry(d);
    return (select jsonb_build_object('mime', p.mime, 'data', encode(p.data, 'base64'))
      from groomio_private.queue_photos p where p.entry_id = e.id);

  when 'review' then
    e := groomio_private.customer_entry(d);
    if e.status <> 'completed' then raise exception 'not_completed'; end if;
    if exists (select 1 from groomio_private.reviews r where r.entry_id = e.id) then raise exception 'already_reviewed'; end if;
    if coalesce(d ->> 'rating', '') !~ '^[1-5]$' then raise exception 'invalid_request'; end if;
    insert into groomio_private.reviews (entry_id, branch_id, barber_id, customer_user_id, reviewer_name, rating, comment)
    values (e.id, e.branch_id, e.barber_id, e.customer_user_id,
      groomio_private.short_name(coalesce(nullif((select p.display_name from groomio_private.profiles p where p.user_id = e.customer_user_id), ''), e.customer_name)),
      (d ->> 'rating')::smallint, left(btrim(coalesce(d ->> 'comment', '')), 200));
    return groomio_private.ticket_json(e.id);

  when 'favourite' then
    if uid is null then raise exception 'sign_in_required'; end if;
    if not exists (select 1 from groomio_private.hairstyles h where h.id = d ->> 'style') then raise exception 'style_unavailable'; end if;
    if coalesce((d ->> 'on')::boolean, true) then
      insert into groomio_private.favourites (user_id, hairstyle_id) values (uid, d ->> 'style') on conflict do nothing;
    else
      delete from groomio_private.favourites where user_id = uid and hairstyle_id = d ->> 'style';
    end if;
    return coalesce((select jsonb_agg(v.hairstyle_id order by v.created_at) from groomio_private.favourites v where v.user_id = uid), '[]'::jsonb);

  when 'notifications' then
    r := coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'message', n.message,
        'read', n.read_at is not null, 'at', n.created_at) order by n.created_at desc)
      from (select * from groomio_private.notifications n2
            where (uid is not null and n2.user_id = uid) or n2.entry_id in (select groomio_private.device_entries(d))
            order by n2.created_at desc limit 50) n), '[]'::jsonb);
    update groomio_private.notifications n set read_at = now()
    where n.read_at is null and ((uid is not null and n.user_id = uid) or n.entry_id in (select groomio_private.device_entries(d)));
    return r;

  when 'visits' then
    return coalesce((select jsonb_agg(groomio_private.visit_json(q.id) order by q.completed_at desc)
      from groomio_private.queue_entries q
      where q.status = 'completed' and q.id in (select groomio_private.device_entries(d))), '[]'::jsonb);

  when 'profile' then
    return jsonb_build_object(
      'visits', (select count(*) from groomio_private.queue_entries q where q.status = 'completed'
        and q.id in (select groomio_private.device_entries(d))),
      'reviews', coalesce((select jsonb_agg(jsonb_build_object('salon', groomio_private.salon_name(r2.branch_id),
          'rating', r2.rating, 'comment', r2.comment) order by r2.created_at desc)
        from groomio_private.reviews r2 where r2.entry_id in (select groomio_private.device_entries(d))), '[]'::jsonb));

  when 'update_profile' then
    if uid is null then raise exception 'sign_in_required'; end if;
    nm := btrim(coalesce(d ->> 'name', ''));
    if char_length(nm) not between 1 and 40 then raise exception 'invalid_name'; end if;
    if nullif(btrim(coalesce(d ->> 'phone', '')), '') is not null and btrim(d ->> 'phone') !~ '^\+?[0-9 ]{7,20}$' then
      raise exception 'invalid_phone';
    end if;
    insert into groomio_private.profiles (user_id, display_name, phone)
    values (uid, nm, nullif(btrim(coalesce(d ->> 'phone', '')), ''))
    on conflict (user_id) do update set display_name = excluded.display_name, phone = excluded.phone;
    return jsonb_build_object('name', nm);

  when 'slots' then
    select * into b from groomio_private.branches where slug = lower(btrim(coalesce(d ->> 'branch', ''))) and status = 'active';
    if not found then raise exception 'branch_unavailable'; end if;
    if coalesce(d ->> 'date', '') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'invalid_request'; end if;
    day := (d ->> 'date')::date;
    if day < (now() at time zone b.timezone)::date or day > (now() at time zone b.timezone)::date + 14 then
      return '[]'::jsonb;
    end if;
    select v.default_minutes into dur from groomio_private.services v
    join groomio_private.branch_services bs on bs.service_id = v.id and bs.branch_id = b.id and bs.enabled
    where v.id = groomio_private.as_uuid(d ->> 'service');
    if dur is null then raise exception 'service_unavailable'; end if;
    select count(*) into barbers from groomio_private.staff t
    where t.branch_id = b.id and t.role = 'barber' and t.active and t.status <> 'offline'
      and (groomio_private.as_uuid(d ->> 'barber') is null or t.id = groomio_private.as_uuid(d ->> 'barber'));
    slots := '[]'::jsonb;
    t0 := b.opens_at;
    while t0 + make_interval(mins => dur) <= b.closes_at loop
      if ((day + t0) at time zone b.timezone) > now() + interval '30 minutes' and barbers > (
        select count(*) from groomio_private.appointments a
        where a.branch_id = b.id and a.status = 'accepted'
          and (groomio_private.as_uuid(d ->> 'barber') is null or a.barber_id = groomio_private.as_uuid(d ->> 'barber'))
          and tstzrange(a.starts_at, a.ends_at) && tstzrange((day + t0) at time zone b.timezone,
            (day + t0 + make_interval(mins => dur)) at time zone b.timezone)
      ) then
        slots := slots || to_jsonb(to_char(t0, 'HH24:MI'));
      end if;
      t0 := t0 + interval '30 minutes';
    end loop;
    return slots;

  when 'book' then
    if uid is null then raise exception 'sign_in_required'; end if;
    select * into b from groomio_private.branches where slug = lower(btrim(coalesce(d ->> 'branch', ''))) and status = 'active';
    if not found then raise exception 'branch_unavailable'; end if;
    if not (groomio_private.groomio_customer_slot_ok(b.id, d)) then raise exception 'slot_unavailable'; end if;
    if (select count(*) from groomio_private.appointments a where a.customer_user_id = uid and a.status in ('requested', 'accepted')
        and a.starts_at > now()) >= 3 then raise exception 'too_many_appointments'; end if;
    insert into groomio_private.appointments (branch_id, customer_user_id, customer_name, service_id, service_name, starting_price,
      barber_id, starts_at, ends_at, notes)
    select b.id, uid,
      coalesce(nullif(btrim(d ->> 'name'), ''), nullif(p.display_name, ''), 'Customer'),
      v.id, v.name, bs.starting_price, groomio_private.as_uuid(d ->> 'barber'),
      ((d ->> 'date')::date + (d ->> 'time')::time) at time zone b.timezone,
      ((d ->> 'date')::date + (d ->> 'time')::time + make_interval(mins => v.default_minutes)) at time zone b.timezone,
      left(btrim(coalesce(d ->> 'notes', '')), 160)
    from groomio_private.services v
    join groomio_private.branch_services bs on bs.service_id = v.id and bs.branch_id = b.id
    left join groomio_private.profiles p on p.user_id = uid
    where v.id = groomio_private.as_uuid(d ->> 'service');
    return public.groomio_customer('appointments', '{}'::jsonb);

  when 'appointments' then
    if uid is null then return '[]'::jsonb; end if;
    return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'salon', groomio_private.salon_name(a.branch_id),
        'salonSlug', b2.slug, 'service', a.service_name, 'barber', t.name, 'startsAt', a.starts_at, 'status', a.status,
        'notes', a.notes) order by a.starts_at desc)
      from groomio_private.appointments a join groomio_private.branches b2 on b2.id = a.branch_id
      left join groomio_private.staff t on t.id = a.barber_id
      where a.customer_user_id = uid), '[]'::jsonb);

  when 'cancel_appointment' then
    if uid is null then raise exception 'sign_in_required'; end if;
    update groomio_private.appointments set status = 'cancelled'
    where id = groomio_private.as_uuid(d ->> 'id') and customer_user_id = uid and status in ('requested', 'accepted')
      and starts_at > now();
    if not found then raise exception 'not_found'; end if;
    return public.groomio_customer('appointments', '{}'::jsonb);

  else
    raise exception 'invalid_request';
  end case;
end;
$$;

-- Validates a requested appointment slot against the same rules as the slot list.
create or replace function groomio_private.groomio_customer_slot_ok(p_branch uuid, d jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  b groomio_private.branches;
  slots jsonb;
begin
  select * into b from groomio_private.branches where id = p_branch;
  if coalesce(d ->> 'time', '') !~ '^\d{2}:\d{2}$' then return false; end if;
  if groomio_private.as_uuid(d ->> 'barber') is not null and not exists (
    select 1 from groomio_private.staff t where t.id = groomio_private.as_uuid(d ->> 'barber') and t.branch_id = p_branch
      and t.role = 'barber' and t.active) then
    return false;
  end if;
  slots := public.groomio_customer('slots', d || jsonb_build_object('branch', b.slug));
  return slots ? (d ->> 'time');
end;
$$;

revoke all on all functions in schema groomio_private from public, anon, authenticated;
revoke all on function public.groomio_salons() from public;
revoke all on function public.groomio_salon(text) from public;
revoke all on function public.groomio_hairstyles() from public;
revoke all on function public.groomio_customer(text, jsonb) from public;
grant execute on function public.groomio_salons() to anon, authenticated;
grant execute on function public.groomio_salon(text) to anon, authenticated;
grant execute on function public.groomio_hairstyles() to anon, authenticated;
grant execute on function public.groomio_customer(text, jsonb) to anon, authenticated;
