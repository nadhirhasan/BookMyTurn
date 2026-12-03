import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseClient } from '../supabase/client';

export type AuthOutcome = { ok: true } | { ok: false; error: string; /** 'exists': that email already has an account. */ code?: 'exists' };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
const PHONE = /^\+?[0-9 ()-]{7,20}$/;

/** Mobile-number accounts need an SMS provider, which is not configured yet. */
export function identifierError(value: string) {
  const v = value.trim();
  if (!v) return 'Enter your email address.';
  if (PHONE.test(v) && !v.includes('@')) return 'Mobile number sign-in is not available yet. Use your email address.';
  if (v.length > 254 || !EMAIL.test(v)) return 'Enter a valid email address.';
  return null;
}

// Five failed sign-ins for one identifier pause further attempts on this device for five minutes.
const failures = new Map<string, { n: number; until: number }>();
const lockMinutes = (id: string) => { const f = failures.get(id); return f && f.until > Date.now() ? Math.ceil((f.until - Date.now()) / 60000) : 0; };
function noteFailure(id: string) {
  const f = failures.get(id) ?? { n: 0, until: 0 };
  f.n += 1;
  if (f.n >= 5) { f.n = 0; f.until = Date.now() + 5 * 60000; }
  failures.set(id, f);
  return f.until > Date.now();
}

type ClientGetter = () => { client: Pick<SupabaseClient, 'auth'> | null };

/** Sign-in helpers bound to one app's Supabase client (Customer and Business keep separate sessions). */
export function createAuth(getClient: ClientGetter, unavailable = 'Account access is unavailable right now. You can still continue as a guest.') {
  function auth() {
    const { client } = getClient();
    if (!client) throw new Error(unavailable);
    return client.auth;
  }
  function friendly(error: { code?: string; status?: number; message?: string }) {
    if (error.status === 429 || error.code === 'over_request_rate_limit' || error.code === 'over_email_send_rate_limit') return 'Too many attempts. Please wait a moment and try again.';
    if (error.code === 'user_already_exists' || error.code === 'email_exists') return 'An account with those details already exists. Log in instead.';
    if (error.code === 'weak_password') return 'Choose a stronger password and try again.';
    if (error.code === 'otp_expired') return 'That code is not correct or has expired. Request a new one.';
    if (error.code === 'same_password') return 'Choose a password you have not used for this account.';
    return null;
  }
  async function attempt(run: () => Promise<AuthOutcome>): Promise<AuthOutcome> {
    try { return await run(); } catch (e) {
      return { ok: false, error: e instanceof Error && e.message === unavailable ? e.message : 'Could not connect. Check your connection and try again.' };
    }
  }

  function signIn(identifier: string, password: string) {
    return attempt(async () => {
      const bad = identifierError(identifier);
      if (bad) return { ok: false, error: bad };
      if (!password) return { ok: false, error: 'Enter your password.' };
      const id = identifier.trim().toLowerCase();
      const locked = lockMinutes(id);
      if (locked) return { ok: false, error: `Too many attempts. Try again in ${locked} min.` };
      const { data, error } = await auth().signInWithPassword({ email: id, password });
      if (error || !data.session) {
        if (noteFailure(id)) return { ok: false, error: 'Too many failed attempts. Sign-in is locked for 5 minutes.' };
        return { ok: false, error: (error && friendly(error)) ?? 'Those details do not match an account.' };
      }
      failures.delete(id);
      return { ok: true };
    });
  }

  function register(name: string, identifier: string, password: string, confirm: string) {
    return attempt(async () => {
      if (!name.trim()) return { ok: false, error: 'Enter your name.' };
      const bad = identifierError(identifier);
      if (bad) return { ok: false, error: bad };
      if ([...password].length < 8) return { ok: false, error: 'Use at least 8 characters for your password.' };
      if (password !== confirm) return { ok: false, error: 'The two passwords do not match.' };
      const { data, error } = await auth().signUp({ email: identifier.trim().toLowerCase(), password, options: { data: { name: name.trim().slice(0, 40) } } });
      const exists = error && (error.code === 'user_already_exists' || error.code === 'email_exists' || (error.status === 422 && /already registered|already exists/i.test(error.message)));
      if (exists || (!error && !data.session)) {
        return { ok: false, error: 'An account with those details already exists. Log in instead.', code: 'exists' };
      }
      if (error) return { ok: false, error: friendly(error) ?? 'We could not create your account. Please try again.' };
      return { ok: true };
    });
  }

  /** Sends a 6-digit reset code by email. The reply is the same whether or not an account exists. */
  function requestReset(identifier: string) {
    return attempt(async () => {
      const bad = identifierError(identifier);
      if (bad) return { ok: false, error: bad };
      const { error } = await auth().resetPasswordForEmail(identifier.trim().toLowerCase());
      const f = error && friendly(error);
      return f ? { ok: false, error: f } : { ok: true };
    });
  }

  function resetWithCode(identifier: string, code: string, password: string, confirm: string) {
    return attempt(async () => {
      if (!/^\d{6}$/.test(code.trim())) return { ok: false, error: 'Enter the 6-digit code from the email.' };
      if ([...password].length < 8) return { ok: false, error: 'Use at least 8 characters.' };
      if (password !== confirm) return { ok: false, error: 'The two passwords do not match.' };
      const a = auth();
      const verified = await a.verifyOtp({ email: identifier.trim().toLowerCase(), token: code.trim(), type: 'recovery' });
      if (verified.error || !verified.data.session) return { ok: false, error: 'That code is not correct or has expired. Request a new one.' };
      const updated = await a.updateUser({ password });
      if (updated.error) return { ok: false, error: friendly(updated.error) ?? 'Could not update your password. Please try again.' };
      return { ok: true };
    });
  }

  function signOut() {
    return attempt(async () => {
      const { error } = await auth().signOut({ scope: 'local' });
      return error ? { ok: false, error: 'Could not sign out. Please try again.' } : { ok: true };
    });
  }

  return { signIn, register, requestReset, resetWithCode, signOut };
}

export const { signIn, register, requestReset, resetWithCode, signOut } = createAuth(getSupabaseClient);
