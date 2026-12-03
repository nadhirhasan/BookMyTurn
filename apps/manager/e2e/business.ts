// In-memory stand-in for the groomio_staff API and Supabase Auth, following the server rules
// (supabase/migrations/20261202090000_groomio_staff_api.sql) closely enough for the UI:
// role permissions, branch scope, arrival codes with the 5-attempt lockout, the barber
// service flow, availability and owner setup. Tests act as the customer through `world.customer`.
import { expect, type Page } from '@playwright/test';

const uid = (n: number) => `b12e0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const PASSWORD = 'Fixture password 123';
export const USERS = {
  owner: { id: uid(1), email: 'owner@royalsalon.example' },
  manager: { id: uid(2), email: 'mohamed.akurana@royalsalon.example' },
  receptionist: { id: uid(3), email: 'fathima.akurana@royalsalon.example' },
  barber: { id: uid(4), email: 'rizwan.akurana@royalsalon.example' },
  barber2: { id: uid(5), email: 'fazil.akurana@royalsalon.example' },
  outsider: { id: uid(9), email: 'someone@example.invalid' },
} as const;
export type Who = keyof typeof USERS;

type Status = 'available' | 'break' | 'offline';
type Staff = { id: string; name: string; role: 'owner' | 'manager' | 'receptionist' | 'barber'; specialty: string; status: Status; branch: string | null; email: string | null; user: string | null; biz?: string };
type Entry = Record<string, any>;

export function createWorld() {
  const AKU = uid(101), KANDY = uid(102);
  const svc: { id: string; name: string; minutes: number; biz?: string }[] = [{ id: uid(201), name: 'Haircut', minutes: 25 }, { id: uid(202), name: 'Beard trimming', minutes: 15 }, { id: uid(203), name: 'Facial', minutes: 45 }];
  const branches: Record<string, any>[] = [
    { id: AKU, slug: 'royal-salon-akurana', name: 'Akurana Branch', area: 'Akurana', address: '12 Main Street, Akurana', phone: '+94 81 237 4410', status: 'active', accepting: true, opensAt: '09:00', closesAt: '20:30', window: 20, latePolicy: 'expire', fails: 0, lockedUntil: 0, latitude: 7.3667, longitude: 80.6167 },
    { id: KANDY, slug: 'royal-salon-kandy', name: 'Kandy Branch', area: 'Kandy', address: '45 Dalada Veediya, Kandy', phone: '+94 81 222 9087', status: 'active', accepting: true, opensAt: '08:30', closesAt: '21:00', window: 20, latePolicy: 'moveback', fails: 0, lockedUntil: 0, latitude: 7.2936, longitude: 80.6413 },
  ];
  const prices: Record<string, Record<string, { price: number; enabled: boolean }>> = {
    [svc[0]!.id]: { [AKU]: { price: 800, enabled: true }, [KANDY]: { price: 950, enabled: true } },
    [svc[1]!.id]: { [AKU]: { price: 500, enabled: true }, [KANDY]: { price: 600, enabled: true } },
    [svc[2]!.id]: { [AKU]: { price: 2000, enabled: true } },
  };
  const staff: Staff[] = [
    { id: uid(300), name: 'Farhan Ismail', role: 'owner', specialty: '', status: 'available', branch: null, email: USERS.owner.email, user: null },
    { id: uid(301), name: 'Mohamed Aslam', role: 'manager', specialty: '', status: 'available', branch: AKU, email: USERS.manager.email, user: null },
    { id: uid(302), name: 'Fathima Nusra', role: 'receptionist', specialty: '', status: 'available', branch: AKU, email: USERS.receptionist.email, user: null },
    { id: uid(303), name: 'Rizwan Careem', role: 'barber', specialty: 'Fades and beard design', status: 'available', branch: AKU, email: USERS.barber.email, user: null },
    { id: uid(304), name: 'Fazil Rahman', role: 'barber', specialty: 'Facials and treatments', status: 'available', branch: AKU, email: USERS.barber2.email, user: null },
    { id: uid(305), name: 'Imran Hussain', role: 'barber', specialty: 'Classic cuts', status: 'break', branch: AKU, email: null, user: null },
    { id: uid(306), name: 'Nimal Perera', role: 'barber', specialty: 'Fades and classic cuts', status: 'available', branch: KANDY, email: null, user: null },
  ];
  const catalogue = {
    categories: [{ id: '04_Taper_and_Fade', name: 'Taper and Fade' }],
    styles: [{ id: 'taper-mid-taper-fade', category: '04_Taper_and_Fade', name: 'Mid Taper Fade', description: 'Short sides that blend into a longer top.', how: 'Blow-dry forward, finish with matte paste.', thumb: 'mtf-thumb.jpg', images: [{ label: 'Front', path: 'mtf-front.jpg' }, { label: 'Side', path: 'mtf-side.jpg' }] }],
  };
  const ROYAL = uid(50);
  const businesses: { id: string; name: string; demo: boolean }[] = [{ id: ROYAL, name: 'Royal Salon', demo: true }];
  const bizOf = (x: { biz?: string }) => x.biz ?? ROYAL;
  const bizName = (id: string) => businesses.find(z => z.id === id)?.name ?? 'Royal Salon';
  const extraUsers: { id: string; email: string; password: string }[] = [];
  const entries: Entry[] = [];
  const events: { entry: string; kind: string; by: string; amount: number | null; note: string; at: string }[] = [];
  const notifications: { entry: string; message: string; kind: string }[] = [];
  const calls: { action: string; data: any }[] = [];
  const sales: { entry: string; branch: string; collected: number }[] = [];
  let signedIn: string | null = null;
  let tokens = 0;
  let n = 1000;

  const now = () => new Date().toISOString();
  const live = (s: string) => ['not_arrived', 'arrived', 'waiting', 'in_service'].includes(s);
  const fail = (code: string): never => { throw new Error(code); };
  const log = (e: Entry, kind: string, by: string, note: string, amount: number | null = null) => events.push({ entry: e.id, kind, by, amount, note, at: now() });
  const notify = (e: Entry, message: string, kind = 'info') => { if (e.account) notifications.push({ entry: e.id, message, kind }); };
  const branch = (id: string) => branches.find(b => b.id === id) ?? fail('not_found');
  const actor = (d: any) => {
    if (!signedIn) fail('sign_in_required');
    const email = [...Object.values(USERS), ...extraUsers].find(u => u.id === signedIn)!.email;
    for (const s of staff) if (!s.user && s.email === email) s.user = signedIn;
    const mine = staff.filter(s => s.user === signedIn).sort((a, b) => Number(b.role === 'owner') - Number(a.role === 'owner'));
    const a = (d.staff ? mine.find(s => s.id === d.staff) : mine[0]) ?? fail('not_staff');
    return a;
  };
  const PERMS: Record<string, string[]> = {
    manager: ['queue', 'arrive', 'walkin', 'assign', 'cancel', 'absent', 'team', 'overview'],
    receptionist: ['queue', 'arrive', 'walkin', 'assign', 'cancel', 'absent'],
    barber: ['serve', 'walkin', 'arrive', 'absent'],
  };
  const can = (a: Staff, p: string) => a.role === 'owner' || (PERMS[a.role] ?? []).includes(p);
  const scope = (a: Staff) => a.role === 'owner' ? branches.filter(b => bizOf(b) === bizOf(a)).map(b => b.id) : [a.branch!];
  const inScope = (a: Staff, id: string, p: string) => { if (!can(a, p)) fail('not_allowed'); if (!scope(a).includes(id)) fail('not_found'); return branch(id); };
  const entryFor = (a: Staff, id: string, p: string) => {
    if (!can(a, p)) fail('not_allowed');
    const e = entries.find(x => x.id === id && scope(a).includes(x.branch)) ?? fail('not_found');
    if (a.role === 'barber' && e.barber && e.barber !== a.id) fail('not_your_customer');
    return e;
  };
  const statusName = (s: Status) => s === 'offline' ? 'off' : s;
  const salonName = (b: Record<string, any>) => `${bizName(bizOf(b))} — ${b.name.replace(/ Branch$/, '')}`;
  const branchJson = (b: Record<string, any>) => ({
    id: b.id, slug: b.slug, name: b.name, short: b.name.replace(/ Branch$/, ''), salon: salonName(b), area: b.area, address: b.address, phone: b.phone,
    status: b.status, accepting: b.accepting, open: b.status === 'active' && b.accepting, opensAt: b.opensAt, closesAt: b.closesAt, window: b.window, latePolicy: b.latePolicy,
    latitude: b.latitude ?? null, longitude: b.longitude ?? null,
    verifyLockedMinutes: b.lockedUntil > Date.now() ? Math.ceil((b.lockedUntil - Date.now()) / 60000) : 0,
    services: svc.filter(v => prices[v.id]?.[b.id]?.enabled).map(v => ({ id: v.id, name: v.name, price: prices[v.id]![b.id]!.price })),
  });
  const memberJson = (t: Staff) => {
    const cur = entries.find(e => e.barber === t.id && e.status === 'in_service');
    return { id: t.id, name: t.name, role: t.role, specialty: t.specialty, status: statusName(t.status), branchId: t.branch, current: cur ? { id: cur.id, token: cur.token, name: cur.name } : null };
  };
  const entryJson = (e: Entry) => {
    const t = staff.find(s => s.id === e.barber);
    const st = e.style ? catalogue.styles.find(x => x.id === e.style)! : null;
    return {
      id: e.id, token: e.token, name: e.name, type: e.type, status: e.status, branchId: e.branch, arrived: !!e.arrivedAt || e.type !== 'remote',
      deadline: e.status === 'not_arrived' ? e.deadline : null, joinedAt: e.joinedAt, positionAt: e.positionAt, arrivedAt: e.arrivedAt ?? null, startedAt: e.startedAt ?? null, endedAt: e.endedAt ?? null, lateMoves: e.lateMoves ?? 0,
      service: { id: e.service, name: svc.find(v => v.id === e.service)!.name, minutes: 25 },
      barber: t ? { id: t.id, name: t.name } : null,
      hairstyle: st ? { id: st.id, name: st.name, category: 'Taper and Fade', thumb: st.thumb } : null, styleAlert: !!e.styleAlert, styleChange: null,
      hasPhoto: false, notes: e.notes ?? '', account: !!e.account,
      price: { start: e.start, proposed: e.proposed ?? null, agreed: e.agreed ?? null, status: e.priceStatus ?? null, collected: e.collected ?? null, outstanding: e.outstanding ?? null, payment: e.payment ?? null, method: e.method ?? null },
      priceLog: events.filter(v => v.entry === e.id && v.kind === 'price').slice(-4).map(v => ({ at: v.at, by: v.by, amount: v.amount, note: v.note })),
    };
  };
  const meJson = (a: Staff) => ({
    staff: true, staffId: a.id, role: a.role, name: a.name, status: statusName(a.status), specialty: a.specialty,
    business: { id: bizOf(a), name: bizName(bizOf(a)), status: 'active', demo: businesses.find(z => z.id === bizOf(a))?.demo ?? false, commission: 30 },
    branch: a.branch ? { id: a.branch, name: branch(a.branch).name, short: branch(a.branch).name.replace(/ Branch$/, '') } : null,
    memberships: staff.filter(s => s.user === signedIn).map(s => ({ staffId: s.id, role: s.role, business: bizName(bizOf(s)), branch: s.branch ? branch(s.branch).name : null })),
  });
  const pick = (a: Staff, d: any) => { const all = scope(a); return d.branch && all.includes(d.branch) ? [d.branch] : all; };
  const board = (a: Staff, d: any) => {
    const ids = pick(a, d);
    return {
      branches: branches.filter(b => ids.includes(b.id)).map(branchJson),
      barbers: staff.filter(s => s.role === 'barber' && s.branch && ids.includes(s.branch)).map(memberJson),
      entries: entries.filter(e => ids.includes(e.branch)).sort((x, y) => x.positionAt.localeCompare(y.positionAt)).map(entryJson),
      serverNow: now(),
    };
  };
  const join = (b: string, o: { name: string; service: string; barber?: string | null; type: 'remote' | 'walkin'; style?: string | null; notes?: string; account?: boolean }) => {
    const br = branch(b);
    if (!prices[o.service]?.[b]?.enabled) fail('service_unavailable');
    if (o.barber && !staff.some(s => s.id === o.barber && s.branch === b && s.role === 'barber' && s.status !== 'offline')) fail('barber_unavailable');
    tokens += 1;
    const e: Entry = {
      id: uid(++n), token: `UN${String(tokens).padStart(3, '0')}`, name: o.name, type: o.type, status: o.type === 'remote' ? 'not_arrived' : 'waiting', branch: b,
      service: o.service, start: prices[o.service]![b]!.price, barber: o.barber ?? null, style: o.style ?? null, notes: o.notes ?? '', account: !!o.account,
      joinedAt: now(), positionAt: new Date(Date.now() + tokens).toISOString(), arrivedAt: o.type === 'remote' ? null : now(),
      deadline: o.type === 'remote' ? new Date(Date.now() + br.window * 60000).toISOString() : null,
      code: o.type === 'remote' ? String(100000 + tokens * 7919 % 899999) : null,
    };
    entries.push(e);
    log(e, 'joined', o.type === 'remote' ? 'Customer' : 'Staff', o.type);
    return e;
  };
  const busy = (id: string) => entries.find(e => e.barber === id && e.status === 'in_service');

  function staffAction(action: string, d: any) {
    calls.push({ action, data: d });
    if (action === 'me') {
      try { return meJson(actor(d)); } catch (e) { if ((e as Error).message === 'not_staff') return { staff: false }; throw e; }
    }
    const a = actor(d);
    switch (action) {
      case 'board': return board(a, d);
      case 'dashboard': {
        if (!can(a, 'overview')) fail('not_allowed');
        const ids = pick(a, d);
        return {
          branches: branches.filter(b => ids.includes(b.id)).map(b => {
            const es = entries.filter(e => e.branch === b.id && e.status !== 'cancelled');
            const sold = sales.filter(s => s.branch === b.id).reduce((x, s) => x + s.collected, 0);
            return { id: b.id, name: b.name, short: b.name.replace(/ Branch$/, ''), customers: es.length, remote: es.filter(e => e.type === 'remote').length, walkin: es.filter(e => e.type !== 'remote').length,
              waiting: es.filter(e => ['not_arrived', 'arrived', 'waiting'].includes(e.status)).length, completed: sales.filter(s => s.branch === b.id).length, salesToday: sold, salesMonth: sold + 42000,
              activeBarbers: staff.filter(s => s.branch === b.id && s.role === 'barber' && s.status !== 'offline').length };
          }),
          week: Array.from({ length: 7 }, (_, i) => ({ day: new Date(Date.now() - (6 - i) * 864e5).toISOString().slice(0, 10), sales: i === 6 ? sales.filter(s => ids.includes(s.branch)).reduce((x, s) => x + s.collected, 0) : 3000 + i * 500 })),
          live: entries.filter(e => ids.includes(e.branch) && live(e.status)).slice(0, 5).map(e => ({ id: e.id, token: e.token, name: e.name, service: svc.find(v => v.id === e.service)!.name, status: e.status })),
        };
      }
      case 'verify': {
        const b = inScope(a, d.branch, 'arrive');
        if (b.lockedUntil > Date.now()) return { ok: false, reason: 'locked', minutes: Math.ceil((b.lockedUntil - Date.now()) / 60000) };
        if (!/^\d{6}$/.test(d.code ?? '')) return { ok: false, reason: 'format' };
        const e = entries.find(x => x.branch === b.id && x.status === 'not_arrived' && x.code === d.code);
        if (!e || (d.entry && e.id !== d.entry)) {
          b.fails += 1;
          if (b.fails >= 5) { b.fails = 0; b.lockedUntil = Date.now() + 5 * 60000; return { ok: false, reason: 'locked_now', minutes: 5 }; }
          return { ok: false, reason: 'mismatch', left: 5 - b.fails };
        }
        b.fails = 0; e.status = 'arrived'; e.arrivedAt = now(); e.code = null; e.deadline = null;
        notify(e, `Your arrival at ${salonName(b)} is verified.`);
        return { ok: true, entry: e.id, token: e.token, name: e.name };
      }
      case 'walkin': {
        const b = inScope(a, d.branch, 'walkin');
        return entryJson(join(b.id, { name: (d.name ?? '').trim() || 'Walk-in guest', service: d.service, barber: d.barber === 'any' ? null : d.barber, type: 'walkin' }));
      }
      case 'assign': {
        const e = entryFor(a, d.entry, 'assign');
        if (!['not_arrived', 'arrived', 'waiting'].includes(e.status)) fail('invalid_transition');
        if (d.barber !== 'any' && !staff.some(s => s.id === d.barber && s.branch === e.branch && s.role === 'barber' && s.status !== 'offline')) fail('barber_unavailable');
        e.barber = d.barber === 'any' ? null : d.barber;
        return entryJson(e);
      }
      case 'absent': { const e = entryFor(a, d.entry, 'absent'); if (!['not_arrived', 'arrived', 'waiting'].includes(e.status)) fail('invalid_transition'); e.status = 'absent'; e.code = null; e.endedAt = now(); notify(e, 'The salon marked you absent.', 'alert'); return entryJson(e); }
      case 'cancel': { const e = entryFor(a, d.entry, 'cancel'); if (e.status === 'in_service') fail('service_started'); if (!live(e.status)) fail('invalid_transition'); e.status = 'cancelled'; e.code = null; e.endedAt = now(); return entryJson(e); }
      case 'reinstate': {
        const e = entryFor(a, d.entry, 'arrive');
        if (!['expired', 'absent'].includes(e.status)) fail('invalid_transition');
        if (e.type === 'remote' && !e.arrivedAt) { e.status = 'not_arrived'; e.deadline = new Date(Date.now() + 20 * 60000).toISOString(); e.code = String(200000 + tokens); }
        else e.status = e.type === 'remote' ? 'arrived' : 'waiting';
        e.positionAt = new Date(Date.now() + 99999).toISOString(); e.endedAt = null;
        return entryJson(e);
      }
      case 'resend': { const e = entryFor(a, d.entry, 'queue'); if (!e.account) fail('no_account'); notify(e, `Reminder: your queue code is ${e.token}.`, 'turn'); return { ok: true }; }
      case 'photo': return null;
      case 'seen': { const e = entryFor(a, d.entry, a.role === 'barber' ? 'serve' : 'queue'); e.styleAlert = false; return { ok: true }; }
      case 'start': {
        if (a.role !== 'barber') fail('not_allowed');
        const e = entryFor(a, d.entry, 'serve');
        if (e.status === 'not_arrived') fail('not_arrived');
        if (!['arrived', 'waiting'].includes(e.status)) fail('invalid_transition');
        if (a.status !== 'available') fail('barber_unavailable');
        if (busy(a.id)) fail('barber_busy');
        Object.assign(e, { status: 'in_service', barber: a.id, startedAt: now(), priceStatus: null, proposed: null, agreed: null });
        notify(e, `${a.name} has started your service.`, 'turn');
        return entryJson(e);
      }
      case 'propose': {
        const e = entryFor(a, d.entry, 'serve');
        if (e.status !== 'in_service' || e.barber !== a.id) fail('not_your_customer');
        const amt = Number(d.amount);
        if (!(amt > 0)) fail('invalid_amount');
        const note = (d.note ?? '').trim();
        if (e.agreed != null && !note) fail('reason_required');
        e.proposed = Math.round(amt); e.priceStatus = 'proposed';
        log(e, 'price', a.name, note || (d.inPerson ? 'Agreed in person' : 'Proposed to customer'), e.proposed);
        if (d.inPerson) { e.agreed = e.proposed; e.priceStatus = 'agreed'; log(e, 'price', a.name, `Agreed by customer (recorded by ${a.name})`, e.agreed); }
        return entryJson(e);
      }
      case 'complete': {
        const e = entryFor(a, d.entry, a.role === 'barber' ? 'serve' : 'cancel');
        if (e.status === 'completed') return entryJson(e);
        if (e.status !== 'in_service') fail('invalid_transition');
        if (e.agreed == null) fail('price_not_agreed');
        const c = Number(d.collected);
        if (!(c >= 0)) fail('invalid_amount');
        Object.assign(e, { status: 'completed', collected: c, outstanding: Math.max(0, e.agreed - c), payment: c >= e.agreed ? 'paid' : c > 0 ? 'partial' : 'unpaid', method: d.method, endedAt: now() });
        sales.push({ entry: e.id, branch: e.branch, collected: c });
        return entryJson(e);
      }
      case 'cancel_service': {
        const e = entryFor(a, d.entry, a.role === 'barber' ? 'serve' : 'cancel');
        if (e.status !== 'in_service') fail('invalid_transition');
        if (d.requeue) Object.assign(e, { status: e.type === 'remote' ? 'arrived' : 'waiting', startedAt: null, priceStatus: null, proposed: null, agreed: null });
        else Object.assign(e, { status: 'cancelled', endedAt: now() });
        return entryJson(e);
      }
      case 'set_status': {
        const t = staff.find(s => s.id === (d.barber ?? a.id)) ?? fail('not_found');
        if (t.id !== a.id && !(can(a, 'team') && t.branch && scope(a).includes(t.branch))) fail('not_allowed');
        const st: Status = d.status === 'off' ? 'offline' : d.status;
        if (st !== 'available' && busy(t.id)) fail('barber_busy');
        t.status = st;
        return memberJson(t);
      }
      case 'staff_list': if (a.role !== 'owner') fail('not_allowed'); return staffList(a);
      case 'save_staff': {
        if (a.role !== 'owner') fail('not_allowed');
        if ((d.name ?? '').trim().length < 2) fail('invalid_name');
        const st: Status = d.status === 'off' ? 'offline' : d.status === 'break' ? 'break' : 'available';
        const email = (d.email ?? '').trim().toLowerCase() || null;
        if (email && staff.some(s => s.email === email && s.id !== d.id)) throw Object.assign(new Error('duplicate key value violates unique constraint "staff_email_idx"'), { pg: '23505' });
        if (!d.id) { inScope(a, d.branch, 'team'); staff.push({ id: uid(++n), name: d.name.trim(), role: d.role, specialty: d.specialty ?? '', status: st, branch: d.branch, email, user: null, biz: bizOf(a) }); }
        else { const t = staff.find(s => s.id === d.id) ?? fail('not_found'); Object.assign(t, { name: d.name.trim(), role: d.role, specialty: d.specialty ?? '', status: st, email: t.user ? t.email : email }); }
        return staffList(a);
      }
      case 'remove_staff': { if (a.role !== 'owner') fail('not_allowed'); const t = staff.find(s => s.id === d.id) ?? fail('not_found'); if (busy(t.id)) fail('barber_busy'); staff.splice(staff.indexOf(t), 1); return staffList(a); }
      case 'transfer': {
        if (a.role !== 'owner') fail('not_allowed');
        const t = staff.find(s => s.id === d.id) ?? fail('not_found');
        if (busy(t.id)) fail('barber_busy');
        entries.forEach(e => { if (e.barber === t.id && ['not_arrived', 'arrived', 'waiting'].includes(e.status)) e.barber = null; });
        t.branch = d.branch;
        return staffList(a);
      }
      case 'update_branch': {
        if (a.role !== 'owner') fail('not_allowed');
        const b = branch(d.branch);
        if (!/^\+?[0-9 ]{7,20}$/.test(d.phone ?? '')) fail('invalid_phone');
        if (!(d.closesAt > d.opensAt)) fail('invalid_hours');
        Object.assign(b, { address: d.address, phone: d.phone, opensAt: d.opensAt, closesAt: d.closesAt, window: d.window, accepting: d.accepting, latePolicy: d.latePolicy });
        if ('latitude' in d) { if (typeof d.latitude !== 'number' || typeof d.longitude !== 'number') fail('invalid_location'); Object.assign(b, { latitude: d.latitude, longitude: d.longitude }); }
        return branchJson(b);
      }
      case 'add_branch': {
        if (a.role !== 'owner') fail('not_allowed');
        if (!/^\+?[0-9 ]{7,20}$/.test(d.phone ?? '')) fail('invalid_phone');
        if (typeof d.latitude !== 'number' || typeof d.longitude !== 'number') fail('invalid_location');
        calls.push({ action: 'add_branch', data: d });
        const name = /branch$/i.test(d.name) ? d.name : `${d.name} Branch`;
        const firstOf = branches.find(x => bizOf(x) === bizOf(a));
        const b = { id: uid(++n), biz: bizOf(a), slug: `${bizName(bizOf(a))} ${d.name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, area: d.name, address: d.address, phone: d.phone, status: 'active', accepting: true,
          opensAt: d.opensAt, closesAt: d.closesAt, window: 20, latePolicy: 'expire', fails: 0, lockedUntil: 0, latitude: d.latitude, longitude: d.longitude };
        branches.push(b);
        if (firstOf) { for (const v of svc) { const p = prices[v.id]?.[firstOf.id]; if (p) prices[v.id]![b.id] = { ...p }; } }
        else {
          // The owner's first salon starts with the standard menu.
          for (const [nm, mins, price, on] of [['Haircut', 25, 800, true], ['Beard trimming', 15, 500, true], ['Haircut and beard', 35, 1200, true], ['Facial', 45, 2000, true], ['Cleanup', 30, 1000, false]] as const) {
            const id = uid(++n); svc.push({ id, name: nm, minutes: mins, biz: bizOf(a) }); prices[id] = { [b.id]: { price, enabled: on } };
          }
        }
        return branchJson(b);
      }
      case 'services': if (a.role !== 'owner') fail('not_allowed'); return servicesJson(a);
      case 'save_service': {
        if (a.role !== 'owner') fail('not_allowed');
        if ((d.name ?? '').trim().length < 2) fail('invalid_name');
        if (svc.some(v => v.name.toLowerCase() === d.name.trim().toLowerCase() && v.id !== d.id)) fail('service_exists');
        if (d.id) { const v = svc.find(x => x.id === d.id) ?? fail('not_found'); v.name = d.name.trim(); v.minutes = d.minutes; }
        else { const v = { id: uid(++n), name: d.name.trim(), minutes: d.minutes, biz: bizOf(a) }; svc.push(v); prices[v.id] = Object.fromEntries(branches.filter(b => bizOf(b) === bizOf(a)).map(b => [b.id, { price: d.price, enabled: true }])); }
        return servicesJson(a);
      }
      case 'set_price': { if (a.role !== 'owner') fail('not_allowed'); const p = prices[d.service]?.[d.branch] ?? fail('not_found'); p.price = d.price; return servicesJson(a); }
      case 'toggle_service': { if (a.role !== 'owner') fail('not_allowed'); const p = prices[d.service]?.[d.branch] ?? fail('not_found'); p.enabled = !p.enabled; return servicesJson(a); }
      case 'add_service_to_branch': { if (a.role !== 'owner') fail('not_allowed'); const row = prices[d.service] ?? fail('not_found'); row[d.branch] = { price: Math.min(...Object.values(row).map(p => p.price)), enabled: true }; return servicesJson(a); }
      default: return fail('invalid_request');
    }
  }
  // Owner sign-up: only the business and its owner; salons, services and staff come later.
  function register(d: any) {
    calls.push({ action: 'register', data: d });
    if (!signedIn) fail('sign_in_required');
    if (staff.some(t => t.user === signedIn && t.role === 'owner')) fail('already_owner');
    if ((d.name ?? '').trim().length < 2) fail('invalid_owner_name');
    if (!/^\+?[0-9 ]{7,20}$/.test(d.phone ?? '')) fail('invalid_phone');
    if ((d.business ?? '').trim().length < 2) fail('invalid_salon_name');
    const z = { id: uid(++n), name: d.business.trim(), demo: false };
    businesses.push(z);
    const email = [...Object.values(USERS), ...extraUsers].find(u => u.id === signedIn)!.email;
    const owner: Staff = { id: uid(++n), name: d.name.trim(), role: 'owner', specialty: '', status: 'available', branch: null, email, user: signedIn, biz: z.id };
    staff.push(owner);
    return meJson(owner);
  }
  const staffList = (a: Staff) => staff.filter(s => s.role !== 'owner' && bizOf(s) === bizOf(a)).map(s => ({ id: s.id, name: s.name, role: s.role, specialty: s.specialty, status: statusName(s.status), branchId: s.branch, email: s.email, linked: !!s.user, self: s.id === a.id }));
  const servicesJson = (a: Staff) => svc.filter(v => bizOf(v) === bizOf(a)).map(v => ({ id: v.id, name: v.name, minutes: v.minutes, branches: prices[v.id] ?? {} }));

  // What customers do in the Customer app.
  const customer = {
    join: (o: { name: string; branch?: 'aku' | 'kandy'; style?: boolean; notes?: string; barber?: string | null; account?: boolean } = { name: 'Kasun' }) =>
      join(o.branch === 'kandy' ? KANDY : AKU, { name: o.name, service: svc[0]!.id, type: 'remote', style: o.style ? 'taper-mid-taper-fade' : null, notes: o.notes, barber: o.barber ?? null, account: o.account ?? true }),
    agree: (e: Entry) => { if (e.priceStatus !== 'proposed') throw new Error('nothing to agree'); e.agreed = e.proposed; e.priceStatus = 'agreed'; log(e, 'price', 'Customer', 'Agreed by customer', e.agreed); },
    expire: (e: Entry) => { e.status = 'expired'; e.code = null; e.endedAt = now(); },
  };

  return {
    staff, entries, branches, businesses, calls, notifications, sales, customer, AKU, KANDY,
    get signedIn() { return signedIn; },
    async install(page: Page) {
      await page.route('**/rest/v1/rpc/**', async route => {
        expect(new URL(route.request().url()).host).toBe('example.supabase.co');
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204 });
        const name = new URL(route.request().url()).pathname.split('/').at(-1);
        const body = route.request().postDataJSON() ?? {};
        try {
          if (name === 'groomio_hairstyles') return route.fulfill({ json: catalogue });
          if (name === 'groomio_register') return route.fulfill({ json: register(body.p_data ?? {}) });
          expect(name).toBe('groomio_staff');
          return route.fulfill({ json: staffAction(body.p_action, body.p_data ?? {}) });
        } catch (e) {
          const err = e as Error & { pg?: string };
          return route.fulfill({ status: 400, json: { code: err.pg ?? 'P0001', message: err.message, details: null, hint: null } });
        }
      });
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8+P9/PQAI8gN8l9+gAAAAAElFTkSuQmCC', 'base64');
      // Map tiles: a blank tile, so tests never depend on OpenStreetMap.
      await page.route('**/tile.openstreetmap.org/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: png }));
      await page.route('**/storage/v1/object/public/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: png }));
      await page.route('**/auth/v1/**', async route => {
        expect(new URL(route.request().url()).host).toBe('example.supabase.co');
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204 });
        const path = new URL(route.request().url()).pathname;
        const who = [...Object.values(USERS), ...extraUsers].find(u => u.id === signedIn);
        const userOf = (u: { id: string; email: string }) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: '2026-12-01T00:00:00Z', created_at: '2026-12-01T00:00:00Z',
          app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {}, identities: [], is_anonymous: false });
        const sessionOf = (u: { id: string; email: string }) => {
          const jwt = `${Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: u.id, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.sig`;
          return { user: userOf(u), access_token: jwt, refresh_token: `refresh-${u.id}`, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600 };
        };
        if (path.endsWith('/user')) return who ? route.fulfill({ json: userOf(who) }) : route.fulfill({ status: 401, json: { code: 'no_session', msg: 'No session' } });
        if (path.endsWith('/logout')) { signedIn = null; return route.fulfill({ status: 204 }); }
        if (path.endsWith('/recover')) return route.fulfill({ json: {} });
        if (path.endsWith('/signup')) {
          const b = route.request().postDataJSON();
          if (extraUsers.some(x => x.email === b.email)) return route.fulfill({ status: 422, json: { code: 422, error_code: 'user_already_exists', msg: 'User already registered' } });
          const u = Object.values(USERS).find(x => x.email === b.email) ?? (() => { const x = { id: uid(++n), email: b.email as string, password: b.password as string }; extraUsers.push(x); return x; })();
          signedIn = u.id;
          return route.fulfill({ json: sessionOf(u) });
        }
        if (path.endsWith('/token')) {
          const b = route.request().postDataJSON();
          const known = Object.values(USERS).find(x => x.email === b.email && b.password === PASSWORD);
          const u = known ?? extraUsers.find(x => x.email === b.email && x.password === b.password);
          if (!u) return route.fulfill({ status: 400, json: { code: 'invalid_credentials', msg: 'Invalid login credentials' } });
          signedIn = u.id;
          return route.fulfill({ json: sessionOf(u) });
        }
        throw new Error(`Unexpected Auth request: ${path}`);
      });
    },
  };
}
export type World = ReturnType<typeof createWorld>;

/** Opens the Business app and signs in as one of the fixture accounts. */
export async function signIn(page: Page, who: Who, world = createWorld()) {
  await world.install(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Run your salon with Groomio' })).toBeVisible();
  await page.getByLabel('Email address', { exact: true }).fill(USERS[who].email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  if (who !== 'outsider') await expect(page.getByRole('heading', { name: 'Royal Salon' })).toBeVisible();
  return world;
}

/** Visible-only locators (sheets and inactive views can stay mounted). */
export const vt = (page: Page, text: string | RegExp, options?: { exact?: boolean }) => page.getByText(text, options).filter({ visible: true });
export const vl = (page: Page, text: string | RegExp, options?: { exact?: boolean }) => page.getByLabel(text, options).filter({ visible: true });

/** Opens the map from a sheet and confirms the pin at the device location. */
export const pinOnMap = async (page: Page) => {
  await page.getByRole('button', { name: /Salon location: pin it on the map/ }).click();
  await expect(page.getByRole('heading', { name: 'Salon location' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Use my current location' })).toBeEnabled();
  await page.getByRole('button', { name: 'Confirm location' }).click();
  await expect(page.getByRole('button', { name: /Salon location: pinned/ })).toBeVisible();
};
