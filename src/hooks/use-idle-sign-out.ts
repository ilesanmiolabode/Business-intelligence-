import { useEffect, useRef } from 'react'
import { useSessionStore } from '@/stores/session-store'

/**
 * How long a signed-in person may be inactive before the session ends.
 * A stolen or abandoned session is the risk this closes.
 */
export const IDLE_MINUTES = 30

/** Reads an override so tests can shorten the wait. */
function idleTimeoutMs(): number {
  const override = (globalThis as { __DL_IDLE_TIMEOUT_MS?: number }).__DL_IDLE_TIMEOUT_MS
  return typeof override === 'number' && override > 0 ? override : IDLE_MINUTES * 60_000
}

/**
 * Signs the person out after a period with no activity.
 *
 * Any pointer, keyboard, scroll or focus event counts as activity and resets
 * the clock. When it runs out, the session ends and the sign-in page explains
 * why. The timer is cleared when the component unmounts or the session ends.
 */
export function useIdleSignOut() {
  const signedIn = useSessionStore((s) => s.signedIn)
  const signOutIdle = useSessionStore((s) => s.signOutIdle)
  const timer = useRef<number | null>(null)

  useEffect(() => {
    if (!signedIn) return

    const reset = () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => signOutIdle(), idleTimeoutMs())
    }

    const events: (keyof WindowEventMap)[] = [
      'pointerdown',
      'pointermove',
      'keydown',
      'wheel',
      'scroll',
      'touchstart',
      'focus',
    ]
    for (const event of events) window.addEventListener(event, reset, { passive: true })
    reset()

    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
      for (const event of events) window.removeEventListener(event, reset)
    }
  }, [signedIn, signOutIdle])
}
