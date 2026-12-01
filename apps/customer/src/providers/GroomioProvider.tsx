import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { useToast } from '@/components/kit';
import { api, ApiError } from '@/lib/groomio/api';
import { signOut as authSignOut } from '@/lib/groomio/auth';
import { loadDevice, rememberTicket, saveDevice, type DeviceState } from '@/lib/groomio/device';
import { isActive, type Catalogue, type CustomerState, type Hairstyle, type Photo, type Salon, type Ticket, type TicketRef } from '@/lib/groomio/types';
import { useSession } from './SessionProvider';

export type Draft = { service: string | null; barber: string; style: string | null; notes: string; photo: (Photo & { uri: string }) | null; name: string };
const blankDraft: Draft = { service: null, barber: 'any', style: null, notes: '', photo: null, name: '' };

type Ctx = {
  mode: 'loading' | 'welcome' | 'guest' | 'account' | 'unconfigured';
  isGuest: boolean;
  profile: CustomerState['profile'];
  authMode: 'login' | 'register';
  setAuthMode: (m: 'login' | 'register') => void;
  continueAsGuest: () => void;
  exit: (then?: 'login' | 'register') => Promise<void>;
  salons: Salon[] | null; salonsError: string | null; refreshSalons: () => Promise<void>;
  catalogue: Catalogue | null; catalogueError: string | null; refreshCatalogue: () => Promise<void>; styleById: (id: string | null | undefined) => Hairstyle | undefined; categoryName: (id: string) => string;
  favourites: string[]; toggleFavourite: (id: string) => Promise<void>;
  ticket: Ticket | null; ticketRef: TicketRef | null; tickets: TicketRef[];
  adoptTicket: (ticket: Ticket, key: string) => void; refreshTicket: () => Promise<Ticket | null>; applyTicket: (t: Ticket) => void;
  unread: number; refreshState: () => Promise<void>; markRead: () => void;
  draft: Draft; setDraft: (patch: Partial<Draft>) => void; resetDraft: () => void;
  branch: string | null; setBranch: (slug: string | null) => void;
};
const GroomioContext = createContext<Ctx | null>(null);
export function useGroomio() {
  const ctx = useContext(GroomioContext);
  if (!ctx) throw new Error('useGroomio must be used inside GroomioProvider.');
  return ctx;
}

export function GroomioProvider({ children }: { children: ReactNode }) {
  const session = useSession();
  const toast = useToast();
  const [device, setDevice] = useState<DeviceState | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [stored, setState] = useState<(CustomerState & { uid: string | null }) | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [salons, setSalons] = useState<Salon[] | null>(null);
  const [salonsError, setSalonsError] = useState<string | null>(null);
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [catalogueError, setCatalogueError] = useState<string | null>(null);
  const [guestFavs, setGuestFavs] = useState<string[]>([]);
  const [draft, setDraftState] = useState<Draft>(blankDraft);
  const [branch, setBranch] = useState<string | null>(null);
  const seen = useRef<Record<string, Set<string>>>({});

  useEffect(() => { void loadDevice().then(setDevice); }, []);
  const updateDevice = useCallback((fn: (d: DeviceState) => DeviceState) => {
    setDevice(d => { const next = fn(d ?? { guest: false, tickets: [], current: null }); void saveDevice(next); return next; });
  }, []);

  const signedIn = session.status === 'authenticated';
  const mode: Ctx['mode'] = session.status === 'unconfigured' ? 'unconfigured'
    : !device || session.status === 'loading' ? 'loading' : signedIn ? 'account' : device.guest ? 'guest' : 'welcome';
  const userId = session.session?.user.id ?? null;
  const state = stored && stored.uid === userId ? stored : null;

  // Prototype alerts when the queue moves: your turn, you are next, marked absent.
  const watch = useCallback((t: Ticket) => {
    const s = seen.current[t.id] ?? (seen.current[t.id] = new Set());
    const once = (key: string, run: () => void) => { if (!s.has(key)) { s.add(key); run(); } };
    if (t.status === 'in_service') once('turn', () => toast(`Your turn, ${t.name}. Please go to ${t.barber?.name ?? 'your barber'}'s chair.`, 'alert'));
    else if ((t.status === 'arrived' || t.status === 'waiting' || t.status === 'not_arrived') && t.ahead === 1) once('next', () => toast('You are next. Please be at the salon now.', 'alert'));
    else if (t.status === 'absent') once('absent', () => toast('You were marked absent. You can rejoin from My queue.', 'alert'));
  }, [toast]);
  const applyTicket = useCallback((t: Ticket) => {
    setTicket(prev => {
      if (prev && prev.id === t.id) watch(t);
      else { const s = seen.current[t.id] ?? (seen.current[t.id] = new Set()); if (t.status === 'in_service') s.add('turn'); if (t.ahead === 1) s.add('next'); if (t.status === 'absent') s.add('absent'); }
      return t;
    });
  }, [watch]);

  const tickets = useMemo(() => device?.tickets ?? [], [device]);
  const ticketRef = device?.current ?? null;

  const refreshState = useCallback(async () => {
    if (!device || mode === 'welcome' || mode === 'loading' || mode === 'unconfigured') return;
    try {
      const s = await api.state(device.tickets, device.current);
      setState({ ...s, uid: userId });
      if (s.current) {
        applyTicket(s.current);
        if (!device.current || device.current.id !== s.current.id) {
          const known = device.tickets.find(t => t.id === s.current!.id);
          updateDevice(d => ({ ...d, current: known ?? { id: s.current!.id, key: '', token: s.current!.token } }));
        }
      } else {
        setTicket(null);
        if (device.current) updateDevice(d => ({ ...d, current: null }));
      }
    } catch { /* keep the last known state; screens show their own errors */ }
  }, [device, mode, userId, applyTicket, updateDevice]);

  const refreshRef = useRef(refreshState);
  useEffect(() => { refreshRef.current = refreshState; }, [refreshState]);
  // Refresh on sign-in changes and whenever this device switches to another ticket (join, rejoin, reopen).
  const currentId = device?.current?.id ?? null;
  useEffect(() => { const t = setTimeout(() => void refreshRef.current(), 0); return () => clearTimeout(t); }, [mode, userId, currentId]);

  const refreshTicket = useCallback(async () => {
    if (!ticketRef) return null;
    try { const t = await api.ticket(ticketRef); applyTicket(t); return t; }
    catch (e) {
      if (e instanceof ApiError && e.code === 'not_found') { setTicket(null); updateDevice(d => ({ ...d, current: null })); }
      return null;
    }
  }, [ticketRef, applyTicket, updateDevice]);

  // Live tracking: the server is authoritative; poll every 5 s while a ticket is active.
  const live = !!ticket && isActive(ticket.status);
  useEffect(() => {
    if (!live) return;
    let timer: ReturnType<typeof setInterval> | null = setInterval(() => { void refreshTicket(); void refreshState(); }, 5000);
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active' && !timer) { void refreshTicket(); timer = setInterval(() => { void refreshTicket(); }, 5000); }
      if (s !== 'active' && timer) { clearInterval(timer); timer = null; }
    });
    return () => { if (timer) clearInterval(timer); sub.remove(); };
  }, [live, refreshTicket, refreshState]);

  const refreshSalons = useCallback(async () => {
    try { setSalons(await api.salons()); setSalonsError(null); }
    catch (e) { setSalonsError(e instanceof Error ? e.message : 'Could not load salons.'); }
  }, []);
  const refreshCatalogue = useCallback(async () => {
    try { setCatalogue(await api.hairstyles()); setCatalogueError(null); }
    catch (e) { setCatalogueError(e instanceof Error ? e.message : 'Could not load hairstyles.'); }
  }, []);
  useEffect(() => {
    if (mode !== 'guest' && mode !== 'account') return;
    const t = setTimeout(() => { void refreshSalons(); void refreshCatalogue(); }, 0);
    return () => clearTimeout(t);
  }, [mode, refreshSalons, refreshCatalogue]);

  const styleMap = useMemo(() => new Map((catalogue?.styles ?? []).map(s => [s.id, s])), [catalogue]);
  const catMap = useMemo(() => new Map((catalogue?.categories ?? []).map(c => [c.id, c.name])), [catalogue]);

  const favourites = useMemo(() => (signedIn ? state?.favourites ?? [] : guestFavs), [signedIn, state, guestFavs]);
  const toggleFavourite = useCallback(async (id: string) => {
    const on = !favourites.includes(id);
    if (!signedIn) {
      setGuestFavs(f => on ? [...f, id] : f.filter(x => x !== id));
      toast(on ? 'Saved for this session. Create an account to keep favourites.' : 'Removed from favourites', on ? 'good' : 'info');
      return;
    }
    setState(s => s && { ...s, favourites: on ? [...s.favourites, id] : s.favourites.filter(x => x !== id) });
    try {
      const list = await api.favourite(id, on);
      setState(s => s && { ...s, favourites: list });
      toast(on ? 'Saved to favourites' : 'Removed from favourites', on ? 'good' : 'info');
    } catch (e) {
      setState(s => s && { ...s, favourites: on ? s.favourites.filter(x => x !== id) : [...s.favourites, id] });
      toast(e instanceof Error ? e.message : 'Could not update favourites.');
    }
  }, [favourites, signedIn, toast]);

  const adoptTicket = useCallback((t: Ticket, key: string) => {
    applyTicket(t);
    updateDevice(d => rememberTicket(d, { id: t.id, key, token: t.token }));
  }, [applyTicket, updateDevice]);

  const continueAsGuest = useCallback(() => { updateDevice(d => ({ ...d, guest: true })); toast('Welcome! You are browsing as a guest.', 'good'); }, [toast, updateDevice]);
  const exit = useCallback(async (then: 'login' | 'register' = 'login') => {
    if (signedIn) await authSignOut();
    updateDevice(() => ({ guest: false, tickets: [], current: null }));
    setTicket(null); setState(null); setGuestFavs([]); setDraftState(blankDraft); setAuthMode(then);
    toast('Signed out.');
  }, [signedIn, toast, updateDevice]);

  const value: Ctx = {
    mode, isGuest: mode === 'guest', profile: state?.profile ?? null, authMode, setAuthMode, continueAsGuest, exit,
    salons, salonsError, refreshSalons, catalogue, catalogueError, refreshCatalogue,
    styleById: id => (id ? styleMap.get(id) : undefined), categoryName: id => catMap.get(id) ?? '',
    favourites, toggleFavourite, ticket, ticketRef, tickets, adoptTicket, refreshTicket, applyTicket,
    unread: state?.unread ?? 0, refreshState, markRead: () => setState(s => s && { ...s, unread: 0 }),
    draft, setDraft: patch => setDraftState(d => ({ ...d, ...patch })), resetDraft: () => setDraftState(blankDraft),
    branch, setBranch,
  };
  return <GroomioContext value={value}>{children}</GroomioContext>;
}
