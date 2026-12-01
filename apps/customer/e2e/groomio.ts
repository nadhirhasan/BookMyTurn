// In-memory stand-in for the Groomio v2 API (groomio_salons, groomio_salon, groomio_hairstyles,
// groomio_customer) and Supabase Auth. It follows the server rules closely enough for the UI:
// tokens, private keys, arrival codes, deadlines, price agreement, reviews and favourites.
// Tests move the queue (what salon staff do) through `world.staff`.
import { expect, type Page } from '@playwright/test';

const uid = (n: number) => `c0de0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const USER = { id: uid(900), email: 'amal@example.invalid', password: 'Fixture password 123', name: 'Amal Perera' };
const svc = (n: number, code: string, name: string, icon: string, price: number) => ({ id: uid(100 + n), code, name, icon, price });
const SERVICES = [svc(1, 'haircut', 'Haircut', 'scissors', 800), svc(2, 'beard', 'Beard trimming', 'scissors', 500), svc(3, 'facial', 'Facial', 'spark', 2000)];

function salon(n: number, business: string, branch: string, area: string, o: { open?: boolean; queue?: number; rating?: number | null; reviews?: number; mult?: number } = {}) {
  const slug = `${business} ${area}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return {
    id: uid(n), slug, name: `${business} — ${branch.replace(/ Branch$/, '')}`, business, businessId: uid(50 + n), branch, area, address: `${n} Main Street, ${area}`,
    phone: '+94 81 237 4410', mapUrl: null, latitude: 7.3, longitude: 80.6, hue: 174, photos: [], logo: null,
    open: o.open ?? true, opensAt: '09:00', closesAt: '20:30', queue: o.queue ?? 0, rating: o.rating ?? null, reviewCount: o.reviews ?? 0,
    services: SERVICES.map(v => ({ ...v, price: Math.round((v.price * (o.mult ?? 1)) / 50) * 50 })),
  };
}

export function createWorld() {
  const salons = [
    salon(1, 'Royal Salon', 'Akurana Branch', 'Akurana', { queue: 2, rating: 4.8, reviews: 12 }),
    salon(2, 'Royal Salon', 'Kandy Branch', 'Kandy', { queue: 0, rating: 4.9, reviews: 30, mult: 1.15 }),
    salon(3, 'Fade Lab', 'Dehiwala Branch', 'Dehiwala', { queue: 5, rating: null }),
    salon(4, 'Urban Edge', 'Mount Lavinia Branch', 'Mount Lavinia', { open: false, queue: 0, rating: 4.5, reviews: 3 }),
  ];
  const barbers = [
    { id: uid(201), name: 'Rizwan Careem', specialty: 'Fades', status: 'available', rating: 4.7 },
    { id: uid(202), name: 'Fazil Rahman', specialty: 'Facials', status: 'available', rating: null },
    { id: uid(203), name: 'Imran Hussain', specialty: 'Classic cuts', status: 'break', rating: null },
    { id: uid(204), name: 'Kamal Off', specialty: '', status: 'off', rating: null },
  ];
  const catalogue = {
    categories: [{ id: '01_Short_Haircuts', name: 'Short Haircuts' }, { id: '04_Taper_and_Fade', name: 'Taper and Fade' }, { id: '09_Beard_Styles', name: 'Beard Styles' }],
    styles: [
      { id: 'short-hair-buzz-cut', category: '01_Short_Haircuts', name: 'Buzz Cut', description: 'A short, even cut all over.', how: '', thumb: 'buzz-thumb.jpg', images: [{ label: 'Front', path: 'buzz-front.jpg' }, { label: 'Side', path: 'buzz-side.jpg' }, { label: 'Back', path: 'buzz-back.jpg' }] },
      { id: 'taper-mid-taper-fade', category: '04_Taper_and_Fade', name: 'Mid Taper Fade', description: '', how: 'Blow-dry forward, finish with matte paste.', thumb: 'mtf-thumb.jpg', images: [{ label: 'Front', path: 'mtf-front.jpg' }, { label: 'Side', path: 'mtf-side.jpg' }] },
      { id: 'taper-low-skin-fade', category: '04_Taper_and_Fade', name: 'Low Skin Fade', description: '', how: '', thumb: 'lsf-thumb.jpg', images: [{ label: 'Front', path: 'lsf-front.jpg' }] },
      { id: 'beard-styl-short-boxed-beard', category: '09_Beard_Styles', name: 'Short Boxed Beard', description: '', how: '', thumb: null, images: [] },
    ],
  };
  type Entry = Record<string, any>;
  const entries: Entry[] = [];
  const notes: { id: string; entry: string; user: string | null; kind: string; message: string; read: boolean; at: string }[] = [];
  const favourites: string[] = [];
  const appointments: Record<string, any>[] = [];
  const reviews: { entry: string; rating: number; comment: string; salon: string }[] = [];
  const calls: { action: string; data: any }[] = [];
  let signedIn: string | null = null;
  let profile = { name: USER.name, phone: null as string | null, email: USER.email };
  let n = 0;
  const notify = (e: Entry, message: string, kind = 'info') => notes.unshift({ id: uid(5000 + notes.length), entry: e.id, user: e.user, kind, message, read: false, at: new Date().toISOString() });
  const active = (e: Entry) => ['not_arrived', 'arrived', 'waiting', 'in_service'].includes(e.status);
  const others = () => Array.from({ length: 2 }, (_, i) => ({ label: String(i + 1).padStart(3, '0'), me: false, serving: i === 0 }));
  const ticket = (e: Entry) => {
    const s = salons.find(x => x.id === e.branch)!;
    const ahead = ['not_arrived', 'arrived', 'waiting'].includes(e.status) ? e.ahead : 0;
    return {
      id: e.id, token: e.token, status: e.status, type: 'remote', name: e.name, service: e.service, serviceId: e.serviceId,
      barber: e.barber ? { id: e.barber, name: barbers.find(b => b.id === e.barber)!.name } : null,
      salon: { slug: s.slug, name: s.name, branch: s.branch, address: s.address, phone: s.phone, mapUrl: null, latitude: 7.3, longitude: 80.6, arrivalWindow: 20 },
      joinedAt: e.joinedAt, deadline: e.status === 'not_arrived' ? e.deadline : null, arrivedAt: e.arrivedAt ?? null, startedAt: e.startedAt ?? null, completedAt: e.completedAt ?? null,
      ahead, aheadAtJoin: e.aheadAtJoin, lane: active(e) ? [...others().slice(0, ahead), { label: 'You', me: true, serving: e.status === 'in_service' }] : [{ label: 'You', me: true, serving: false }],
      progress: e.status === 'in_service' ? e.progress ?? 40 : e.status === 'completed' ? 100 : 0,
      price: { status: e.priceStatus ?? null, proposed: e.proposed ?? null, agreed: e.agreed ?? null, collected: e.collected ?? null, outstanding: null, paymentStatus: null },
      hairstyle: e.style ? (() => { const st = catalogue.styles.find(x => x.id === e.style)!; return { id: st.id, name: st.name, category: catalogue.categories.find(c => c.id === st.category)!.name, thumb: st.thumb }; })() : null,
      styleChangedAt: e.styleChangedAt ?? null, notes: e.notes, hasPhoto: !!e.photo, code: e.status === 'not_arrived' ? e.code : null,
      review: reviews.find(r => r.entry === e.id) ?? null, serverNow: new Date().toISOString(),
    };
  };
  const owns = (e: Entry, d: any) => (signedIn && e.user === signedIn) || (d.key && d.key.toUpperCase() === e.key);
  const find = (d: any) => {
    const e = entries.find(x => x.id === d.id && owns(x, d));
    if (!e) throw new Error('not_found');
    return e;
  };
  const device = (d: any) => entries.filter(e => (signedIn && e.user === signedIn) || (d.tickets ?? []).some((t: any) => t.id === e.id && t.key?.toUpperCase() === e.key));
  const join = (branchSlug: string, d: any, from?: Entry) => {
    const s = salons.find(x => x.slug === branchSlug);
    if (!s) throw new Error('branch_unavailable');
    if (!s.open) throw new Error('branch_closed');
    if (signedIn && entries.some(x => x.user === signedIn && active(x))) throw new Error('already_in_queue');
    const service = s.services.find(v => v.id === (from?.serviceId ?? d.service));
    if (!service) throw new Error('service_unavailable');
    n += 1;
    const e: Entry = {
      id: uid(3000 + n), token: `UN${String(10 + n).padStart(3, '0')}`, key: `K7P2X${n}`, code: String(482910 + n), branch: s.id, user: signedIn,
      name: from?.name ?? (d.name || (signedIn ? profile.name : 'Guest Customer')), service: service.name, serviceId: service.id,
      barber: from?.barber ?? (d.barber && d.barber !== 'any' ? d.barber : null), style: from?.style ?? d.style ?? null, notes: from?.notes ?? d.notes ?? '', photo: from?.photo ?? d.photo ?? null,
      status: 'not_arrived', ahead: s.queue, aheadAtJoin: s.queue, joinedAt: new Date().toISOString(), deadline: new Date(Date.now() + 20 * 60000).toISOString(),
    };
    s.queue += 1;
    entries.push(e);
    notify(e, `You joined ${s.name}. Your queue code is ${e.token}.`, 'join');
    return { key: e.key, ticket: ticket(e) };
  };

  const customer = (action: string, d: any): any => {
    calls.push({ action, data: d });
    switch (action) {
      case 'state': {
        let cur: Entry | undefined;
        if (d.current) cur = entries.find(e => e.id === d.current.id && owns(e, d.current));
        if (!cur && signedIn) cur = [...entries].reverse().find(e => e.user === signedIn && active(e));
        const mine = device(d).map(e => e.id);
        return { profile: signedIn ? profile : null, favourites: signedIn ? favourites : [], unread: notes.filter(x => !x.read && (mine.includes(x.entry) || (signedIn && x.user === signedIn))).length, current: cur ? ticket(cur) : null };
      }
      case 'join': return join(d.branch, d);
      case 'ticket': return ticket(find(d));
      case 'reopen': {
        const e = entries.find(x => x.token === String(d.token).toUpperCase() && x.key === String(d.key).toUpperCase() && active(x));
        return e ? { ok: true, ticket: ticket(e) } : { ok: false, reason: 'mismatch' };
      }
      case 'leave': { const e = find(d); if (e.status === 'in_service') throw new Error('service_started'); e.status = 'cancelled'; salons.find(s => s.id === e.branch)!.queue -= 1; return ticket(e); }
      case 'rejoin': { const e = find(d); return join(salons.find(s => s.id === e.branch)!.slug, d, e); }
      case 'style': { const e = find(d); if (!['not_arrived', 'arrived', 'waiting'].includes(e.status)) throw new Error('service_started'); e.style = d.style; e.styleChangedAt = new Date().toISOString(); return ticket(e); }
      case 'agree': { const e = find(d); e.agreed = e.proposed; e.priceStatus = 'agreed'; return ticket(e); }
      case 'discuss': { const e = find(d); e.priceStatus = 'discuss'; return ticket(e); }
      case 'review': {
        const e = find(d);
        if (e.status !== 'completed') throw new Error('not_completed');
        if (reviews.some(r => r.entry === e.id)) throw new Error('already_reviewed');
        reviews.push({ entry: e.id, rating: Number(d.rating), comment: d.comment, salon: salons.find(s => s.id === e.branch)!.name });
        return ticket(e);
      }
      case 'favourite': {
        if (!signedIn) throw new Error('sign_in_required');
        const i = favourites.indexOf(d.style);
        if (d.on && i < 0) favourites.push(d.style);
        if (!d.on && i >= 0) favourites.splice(i, 1);
        return favourites;
      }
      case 'notifications': {
        const mine = device(d).map(e => e.id);
        const list = notes.filter(x => mine.includes(x.entry) || (signedIn && x.user === signedIn)).map(x => ({ id: x.id, kind: x.kind, message: x.message, read: x.read, at: x.at }));
        notes.forEach(x => { if (mine.includes(x.entry)) x.read = true; });
        return list;
      }
      case 'visits': return device(d).filter(e => e.status === 'completed').map(e => ({
        id: e.id, token: e.token, service: e.service, salon: salons.find(s => s.id === e.branch)!.name, salonSlug: '', completedAt: e.completedAt, hairstyle: ticket(e).hairstyle,
        agreed: e.agreed, collected: e.collected, barber: e.barber ? barbers.find(b => b.id === e.barber)!.name : 'Any barber', review: reviews.find(r => r.entry === e.id) ?? null,
      }));
      case 'profile': { const mine = device(d).map(e => e.id); return { visits: device(d).filter(e => e.status === 'completed').length, reviews: reviews.filter(r => mine.includes(r.entry)) }; }
      case 'update_profile': profile = { ...profile, name: d.name, phone: d.phone || null }; return { name: d.name };
      case 'slots': return ['09:00', '09:30', '10:00', '16:30'];
      case 'book': {
        if (!signedIn) throw new Error('sign_in_required');
        const s = salons.find(x => x.slug === d.branch)!;
        appointments.unshift({ id: uid(7000 + appointments.length), salon: s.name, salonSlug: s.slug, service: s.services.find(v => v.id === d.service)!.name, barber: null, startsAt: `${d.date}T${d.time}:00+05:30`, status: 'requested', notes: d.notes });
        return appointments;
      }
      case 'appointments': return signedIn ? appointments : [];
      case 'cancel_appointment': { const a = appointments.find(x => x.id === d.id); if (!a) throw new Error('not_found'); a.status = 'cancelled'; return appointments; }
      default: throw new Error('invalid_request');
    }
  };

  const last = () => entries.at(-1)!;
  // What the salon does from the Business app.
  const staff = {
    verify: (e = last()) => { e.status = 'arrived'; e.arrivedAt = new Date().toISOString(); notify(e, 'Your arrival is verified.'); },
    ahead: (count: number, e = last()) => { e.ahead = count; },
    start: (e = last()) => { e.status = 'in_service'; e.barber = e.barber ?? barbers[0]!.id; e.startedAt = new Date().toISOString(); e.priceStatus = null; e.progress = 40; },
    propose: (amount: number, e = last()) => { e.proposed = amount; e.priceStatus = 'proposed'; },
    complete: (collected: number, e = last()) => { e.status = 'completed'; e.collected = collected; e.agreed = e.agreed ?? collected; e.completedAt = new Date().toISOString(); },
    expire: (e = last()) => { e.status = 'expired'; notify(e, 'Your arrival time ended and your place was released. You can rejoin the queue.', 'alert'); },
    absent: (e = last()) => { e.status = 'absent'; },
    deadlineIn: (ms: number, e = last()) => { e.deadline = new Date(Date.now() + ms).toISOString(); },
  };
  return {
    salons, barbers, catalogue, entries, notes, favourites, appointments, calls, staff, last,
    signIn: () => { signedIn = USER.id; }, signOut: () => { signedIn = null; }, get signedIn() { return signedIn; },
    async install(page: Page) {
      await page.route('**/rest/v1/rpc/**', async route => {
        expect(new URL(route.request().url()).host).toBe('example.supabase.co');
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204 });
        const name = new URL(route.request().url()).pathname.split('/').at(-1);
        const body = route.request().postDataJSON() ?? {};
        try {
          if (name === 'groomio_salons') return route.fulfill({ json: salons });
          if (name === 'groomio_hairstyles') return route.fulfill({ json: catalogue });
          if (name === 'groomio_salon') {
            const s = salons.find(x => x.slug === body.p_slug);
            if (!s) throw new Error('not_found');
            return route.fulfill({ json: { ...s, description: 'Premium grooming in the heart of town.', arrivalWindow: 20, barbers,
              reviewList: s.rating ? [{ name: 'Sameera K.', rating: 5, comment: 'No waiting. I joined from the office and walked in right on time.', at: new Date().toISOString() }] : [],
              siblings: salons.filter(x => x.business === s.business && x.id !== s.id).map(x => ({ slug: x.slug, branch: x.branch })) } });
          }
          expect(name).toBe('groomio_customer');
          return route.fulfill({ json: customer(body.p_action, body.p_data ?? {}) });
        } catch (e) {
          return route.fulfill({ status: 400, json: { code: 'P0001', message: (e as Error).message, details: null, hint: null } });
        }
      });
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8+P9/PQAI8gN8l9+gAAAAAElFTkSuQmCC', 'base64');
      await page.route('**/storage/v1/object/public/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: png }));
      await page.route('**/auth/v1/**', async route => {
        expect(new URL(route.request().url()).host).toBe('example.supabase.co');
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204 });
        const path = new URL(route.request().url()).pathname;
        const user = { id: USER.id, aud: 'authenticated', role: 'authenticated', email: USER.email, email_confirmed_at: '2026-12-01T00:00:00Z', created_at: '2026-12-01T00:00:00Z',
          app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { name: profile.name }, identities: [], is_anonymous: false };
        const jwt = `${Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: USER.id, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.sig`;
        const session = { user, access_token: jwt, refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600 };
        if (path.endsWith('/user')) return route.fulfill({ json: user });
        if (path.endsWith('/logout')) { signedIn = null; return route.fulfill({ status: 204 }); }
        if (path.endsWith('/recover')) return route.fulfill({ json: {} });
        if (path.endsWith('/verify')) {
          const b = route.request().postDataJSON();
          if (b.token !== '123456') return route.fulfill({ status: 403, json: { code: 'otp_expired', msg: 'Token has expired or is invalid' } });
          signedIn = USER.id; return route.fulfill({ json: session });
        }
        if (path.endsWith('/signup') || path.endsWith('/token')) {
          const b = route.request().postDataJSON();
          if (path.endsWith('/token') && b.password !== USER.password) return route.fulfill({ status: 400, json: { code: 'invalid_credentials', msg: 'Invalid login credentials' } });
          if (path.endsWith('/signup')) profile = { ...profile, name: b.data?.name ?? profile.name };
          signedIn = USER.id;
          return route.fulfill({ json: session });
        }
        throw new Error(`Unexpected Auth request: ${path}`);
      });
    },
  };
}
export type World = ReturnType<typeof createWorld>;

export async function start(page: Page, { guest = true, account = false, world = createWorld() }: { guest?: boolean; account?: boolean; world?: World } = {}) {
  await world.install(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Continue as Guest' })).toBeVisible();
  if (account) {
    await vl(page, 'Email address', { exact: true }).fill(USER.email);
    await vl(page, 'Password', { exact: true }).fill(USER.password);
    await page.getByRole('button', { name: 'Log in', exact: true }).last().click();
    await expect(vt(page, /Good (morning|afternoon|evening), Amal/)).toBeVisible();
  } else if (guest) {
    await page.getByRole('button', { name: 'Continue as Guest' }).click();
    await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening)/ })).toBeVisible();
  }
  return world;
}

/** Joins Royal Salon — Akurana from the salon page and lands on My queue. */
export async function joinRoyal(page: Page) {
  await page.getByRole('button', { name: /Royal Salon — Akurana, open/ }).click();
  await page.getByRole('button', { name: 'Join the queue' }).click();
  await expect(page.getByRole('heading', { name: '1. Choose a service' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm and join queue' }).click();
  await expect(vt(page, 'Time left to arrive')).toBeVisible();
}

/** Visible-only text and label locators: tab and stack screens stay mounted but hidden. */
export const vt = (page: Page, text: string | RegExp, options?: { exact?: boolean }) => page.getByText(text, options).filter({ visible: true });
export const vl = (page: Page, text: string | RegExp, options?: { exact?: boolean }) => page.getByLabel(text, options).filter({ visible: true });
