import { useEffect } from 'react'
import { useSessionStore } from '@/stores/session-store'
import { loadCurrentPerson, onAuthChange, hasSession, supabaseAuthEnabled } from '@/lib/auth'
import type { Person } from '@/domain/types'

/**
 * Restores and follows a real Supabase session.
 *
 * When real auth is on, this loads the signed-in person from the database on
 * start (a returning visitor with a valid refresh token) and keeps the store in
 * step as the session changes. When real auth is off it does nothing, so the
 * demo path is untouched.
 */
export function useSupabaseSession() {
  const setRealPerson = useSessionStore((s) => s.setRealPerson)
  const clearRealPerson = useSessionStore((s) => s.clearRealPerson)

  useEffect(() => {
    if (!supabaseAuthEnabled) return

    const toPerson = (p: Awaited<ReturnType<typeof loadCurrentPerson>>): Person | null =>
      p
        ? {
            id: p.id,
            name: p.name,
            email: p.email,
            role: p.role,
            title: p.role.replace(/_/g, ' '),
            initials: p.name
              .split(/\s+/)
              .map((w) => w[0])
              .join('')
              .slice(0, 2)
              .toUpperCase(),
          }
        : null

    // Restore a session that is still valid.
    void (async () => {
      if (await hasSession()) {
        const person = await loadCurrentPerson()
        const mapped = toPerson(person)
        if (mapped) setRealPerson(mapped)
      }
    })()

    const subscription = onAuthChange(async (has) => {
      if (!has) {
        clearRealPerson()
        return
      }
      const person = await loadCurrentPerson()
      const mapped = toPerson(person)
      if (mapped) setRealPerson(mapped)
    })

    return () => subscription.unsubscribe()
  }, [setRealPerson, clearRealPerson])
}
