import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { useToast } from '@customer/components/kit';
import type { Catalogue, Hairstyle } from '@customer/lib/groomio/types';
import { ApiError, setActingStaff, staffApi, staffAuth } from '@/lib/staff/api';
import type { Board, Me } from '@/lib/staff/types';
import { useSession } from './SessionProvider';

export type Tab = 'dash' | 'queue' | 'team' | 'assist' | 'my' | 'serve' | 'branches' | 'staff' | 'services';
export const TABS: Record<Me['role'], { key: Tab; icon: 'home' | 'list' | 'users' | 'user' | 'scissors' | 'building'; label: string }[]> = {
  owner: [{ key: 'dash', icon: 'home', label: 'Dashboard' }, { key: 'queue', icon: 'list', label: 'Queue' }, { key: 'branches', icon: 'building', label: 'Branches' }, { key: 'staff', icon: 'users', label: 'Staff' }, { key: 'services', icon: 'scissors', label: 'Services' }],
  manager: [{ key: 'dash', icon: 'home', label: 'Branch overview' }, { key: 'queue', icon: 'list', label: 'Queue' }, { key: 'team', icon: 'users', label: 'Barbers' }, { key: 'assist', icon: 'user', label: 'Assist' }],
  receptionist: [{ key: 'queue', icon: 'list', label: 'Queue' }, { key: 'team', icon: 'users', label: 'Barbers' }, { key: 'assist', icon: 'user', label: 'Assist' }],
  barber: [{ key: 'my', icon: 'list', label: 'My queue' }, { key: 'serve', icon: 'scissors', label: 'Now serving' }],
};

type Ctx = {
  mode: 'loading' | 'signin' | 'notstaff' | 'inside' | 'unconfigured' | 'error' | 'register';
  /** Keeps the registration wizard on screen while its account and salon are being created. */
  setRegistering: (on: boolean) => void;
  /** Opens the business the owner has just registered, without a reload. */
  finishRegistration: (me: Me) => void;
  me: Me | null; email: string | null; loadError: string | null; retry: () => void;
  tab: Tab; setTab: (t: Tab) => void;
  sel: string; setSel: (branch: string) => void;
  board: Board | null; boardError: string | null; refreshBoard: () => Promise<void>;
  /** The signed-in barber's live availability (from the board, so it follows every change). */
  myStatus: Me['status'];
  /** Milliseconds to add to the device clock to match the server. */
  skew: number;
  /** Runs a staff action: shows its error as a toast, refreshes the queue, resolves to the result or null. */
  run: <T>(task: () => Promise<T>, done?: string | ((r: T) => string | null)) => Promise<T | null>;
  styleById: (id: string | null | undefined) => Hairstyle | undefined;
  signOut: () => Promise<void>;
  switchStaff: (staffId: string) => void;
};
const BusinessContext = createContext<Ctx | null>(null);
export function useBusiness() {
  const ctx = useContext(BusinessContext);
  if (!ctx) throw new Error('useBusiness must be used inside BusinessProvider.');
  return ctx;
}

export function BusinessProvider({ children }: { children: ReactNode }) {
  const session = useSession();
  const toast = useToast();
  const userId = session.session?.user.id ?? null;
  const [stored, setStored] = useState<{ uid: string; me: Me | null; error: string | null } | null>(null);
  const [want, setWant] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [tabState, setTabState] = useState<{ uid: string | null; tab: Tab | null; sel: string }>({ uid: null, tab: null, sel: 'all' });
  const [boardState, setBoardState] = useState<{ key: string; board: Board | null; error: string | null; skew: number } | null>(null);
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const refreshRef = useRef<() => Promise<void>>(async () => {});
  const [registering, setRegistering] = useState(false);
  const [adopt, setAdopt] = useState<Me | null>(null);
  const registeringRef = useRef(false);
  useEffect(() => { registeringRef.current = registering; }, [registering]);
  // Once the new account's session is in place, open the business it just registered.
  useEffect(() => {
    if (!adopt || !userId) return;
    const t = setTimeout(() => { setStored({ uid: userId, me: adopt, error: null }); setTabState({ uid: userId, tab: null, sel: 'all' }); setAdopt(null); setRegistering(false); }, 0);
    return () => clearTimeout(t);
  }, [adopt, userId]);

  const me = stored && stored.uid === userId ? stored.me : null;
  const loadError = stored && stored.uid === userId ? stored.error : null;
  const mode: Ctx['mode'] = session.status === 'unconfigured' ? 'unconfigured'
    : registering ? 'register'
    : session.status === 'loading' ? 'loading'
      : !userId ? 'signin'
        : !stored || stored.uid !== userId ? 'loading'
          : loadError ? 'error' : me ? 'inside' : 'notstaff';

  // Who is signed in, and as which staff member.
  useEffect(() => {
    if (!userId) return;
    // The registration wizard hands over the new business itself.
    if (registeringRef.current) return;
    let live = true;
    setActingStaff(want);
    void staffApi.me().then(r => {
      if (!live) return;
      if (r.staff) setActingStaff(r.staffId);
      setStored({ uid: userId, me: r.staff ? r : null, error: null });
    }, (e: unknown) => { if (live) setStored({ uid: userId, me: null, error: e instanceof ApiError ? e.message : 'Could not load your salon. Check your connection.' }); });
    return () => { live = false; };
  }, [userId, want, nonce]);

  const roleTabs = me ? TABS[me.role] : [];
  const tab: Tab = tabState.uid === userId && tabState.tab && roleTabs.some(t => t.key === tabState.tab) ? tabState.tab : roleTabs[0]?.key ?? 'queue';
  const sel = tabState.uid === userId ? tabState.sel : 'all';
  const setTab = useCallback((t: Tab) => setTabState(s => ({ uid: userId, tab: t, sel: s.uid === userId ? s.sel : 'all' })), [userId]);
  const setSel = useCallback((b: string) => setTabState(s => ({ uid: userId, tab: s.uid === userId ? s.tab : null, sel: b })), [userId]);

  const boardKey = me ? `${me.staffId}:${sel}` : '';
  const refreshBoard = useCallback(async () => {
    if (!me) return;
    const key = `${me.staffId}:${sel}`;
    try {
      const b = await staffApi.board(sel);
      setBoardState({ key, board: b, error: null, skew: new Date(b.serverNow).getTime() - Date.now() });
    } catch (e) {
      setBoardState(s => ({ key, board: s?.key === key ? s.board : null, error: e instanceof ApiError ? e.message : 'Could not refresh the queue.', skew: s?.skew ?? 0 }));
    }
  }, [me, sel]);
  useEffect(() => { refreshRef.current = refreshBoard; }, [refreshBoard]);

  // Live queue: refresh every 5 seconds while the app is in the foreground (Final.md §15.3).
  useEffect(() => {
    if (!me) return;
    let active = AppState.currentState !== 'background';
    const first = setTimeout(() => { void refreshRef.current(); }, 0);
    const timer = setInterval(() => { if (active) void refreshRef.current(); }, 5000);
    const sub = AppState.addEventListener('change', s => { active = s === 'active'; if (active) void refreshRef.current(); });
    return () => { clearTimeout(first); clearInterval(timer); sub.remove(); };
  }, [me, boardKey]);

  // Hairstyle references for the barber's gallery.
  useEffect(() => {
    if (!me || catalogue) return;
    let live = true;
    void staffApi.hairstyles().then(c => { if (live) setCatalogue(c); }, () => {});
    return () => { live = false; };
  }, [me, catalogue]);
  const styles = useMemo(() => new Map((catalogue?.styles ?? []).map(st => [st.id, st])), [catalogue]);
  const styleById = useCallback((id: string | null | undefined) => (id ? styles.get(id) : undefined), [styles]);

  const run = useCallback(async <T,>(task: () => Promise<T>, done?: string | ((r: T) => string | null)) => {
    try {
      const r = await task();
      const msg = typeof done === 'function' ? done(r) : done;
      if (msg) toast(msg, 'good');
      void refreshRef.current();
      return r;
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
      void refreshRef.current();
      return null;
    }
  }, [toast]);

  const signOut = useCallback(async () => {
    const r = await staffAuth.signOut();
    if (!r.ok) { toast(r.error); return; }
    setActingStaff(null);
    setWant(null);
    toast('Signed out.');
  }, [toast]);

  const board = boardState?.key === boardKey ? boardState.board : null;
  const myStatus = (me && board?.barbers.find(x => x.id === me.staffId)?.status) ?? me?.status ?? 'available';
  const value: Ctx = {
    mode, me, email: session.session?.user.email ?? null, loadError, retry: () => setNonce(n => n + 1), setRegistering,
    finishRegistration: m => { setActingStaff(m.staffId); setAdopt(m); },
    tab, setTab, sel, setSel,
    board, boardError: boardState?.key === boardKey ? boardState.error : null, refreshBoard, skew: boardState?.skew ?? 0, myStatus,
    run, styleById, signOut,
    switchStaff: id => { setWant(id); setTabState({ uid: userId, tab: null, sel: 'all' }); },
  };
  return <BusinessContext.Provider value={value}>{children}</BusinessContext.Provider>;
}
