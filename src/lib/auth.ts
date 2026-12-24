import type { AppRole } from '@/domain/types'
import { supabase, supabaseConfigured } from './supabase'

/**
 * Supabase Auth.
 *
 * This is the real identity layer: signing up creates an account, and the
 * database trigger `handle_new_user` creates the company, the profile and the
 * Admin role together (see supabase/migrations/0001). Signing in returns a
 * session; the person's profile and role are read from the database.
 *
 * Real auth is switched on only when both the project is configured and
 * `VITE_SUPABASE_AUTH` is "on". When it is off, the app keeps the demo path,
 * which runs on sample data in the browser so the product can be walked
 * without an account. The two never mix: a real session and sample mode are
 * separate identities.
 */
export const supabaseAuthEnabled =
  supabaseConfigured && import.meta.env.VITE_SUPABASE_AUTH === 'on'

export interface AuthPerson {
  id: string
  name: string
  email: string
  role: AppRole
}

export interface AuthResult {
  ok: boolean
  error?: string
  /** True when the account was created but the email still needs confirming. */
  needsConfirmation?: boolean
}

/** Turns a Supabase error into a plain sentence, never leaking internals. */
function friendly(message: string | undefined): string {
  const m = (message ?? '').toLowerCase()
  if (m.includes('invalid login')) return 'That email and password do not match.'
  if (m.includes('email not confirmed'))
    return 'Confirm your email first, then sign in.'
  if (m.includes('already registered') || m.includes('already exists'))
    return 'An account with that email already exists. Sign in instead.'
  if (m.includes('password should be at least'))
    return 'Use at least 12 characters, with a number and a symbol.'
  if (m.includes('rate limit') || m.includes('too many'))
    return 'Too many tries. Please wait a moment and try again.'
  return 'Something went wrong. Please try again.'
}

export async function signUpWithSupabase(input: {
  name: string
  email: string
  password: string
  companyName: string
}): Promise<AuthResult> {
  if (!supabase) return { ok: false, error: 'No database is connected.' }
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      data: { full_name: input.name.trim(), company_name: input.companyName.trim() },
    },
  })
  if (error) return { ok: false, error: friendly(error.message) }
  // With email confirmation on, no session is returned until the link is clicked.
  return { ok: true, needsConfirmation: !data.session }
}

export async function signInWithSupabase(email: string, password: string): Promise<AuthResult> {
  if (!supabase) return { ok: false, error: 'No database is connected.' }
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  })
  if (error) return { ok: false, error: friendly(error.message) }
  return { ok: true }
}

export async function signOutSupabase(): Promise<void> {
  await supabase?.auth.signOut()
}

/** Ends every session for this account, on all devices. */
export async function signOutEverywhereSupabase(): Promise<void> {
  await supabase?.auth.signOut({ scope: 'global' })
}

/** Reads the signed-in person's profile and role from the database. */
export async function loadCurrentPerson(): Promise<AuthPerson | null> {
  if (!supabase) return null
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, email')
    .eq('id', user.id)
    .maybeSingle()
  if (!profile) return null

  const { data: roleRow } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    .maybeSingle()

  return {
    id: user.id,
    name: profile.full_name,
    email: profile.email,
    role: (roleRow?.role as AppRole) ?? 'department_user',
  }
}

/** Notifies when the session changes (sign-in, sign-out, token refresh). */
export function onAuthChange(
  callback: (hasSession: boolean) => void
): { unsubscribe: () => void } {
  if (!supabase) return { unsubscribe: () => {} }
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(Boolean(session))
  })
  return { unsubscribe: () => data.subscription.unsubscribe() }
}

/** True when a valid session already exists (restores a refresh). */
export async function hasSession(): Promise<boolean> {
  if (!supabase) return false
  const { data } = await supabase.auth.getSession()
  return Boolean(data.session)
}
