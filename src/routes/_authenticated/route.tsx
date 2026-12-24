import { useEffect } from 'react'
import { createFileRoute, Outlet, redirect, useNavigate } from '@tanstack/react-router'
import { AuthenticatedLayout } from '@/components/layout/authenticated-layout'
import { useSessionStore } from '@/stores/session-store'

/**
 * Signed-in area.
 *
 * A signed-out visitor is sent to the sign-in page before any of this renders,
 * so no signed-in page can be reached without a session.
 */
export const Route = createFileRoute('/_authenticated')({
  beforeLoad: () => {
    const { signedIn } = useSessionStore.getState()
    if (!signedIn) {
      throw redirect({ to: '/sign-in' })
    }
  },
  component: RouteComponent,
})

function RouteComponent() {
  const signedIn = useSessionStore((s) => s.signedIn)
  const navigate = useNavigate()

  // The guard above redirects on entry. This covers a session that ends while
  // the page is open, such as inactivity sign-out: go to sign-in at once.
  useEffect(() => {
    if (!signedIn) navigate({ to: '/sign-in', replace: true })
  }, [signedIn, navigate])

  if (!signedIn) {
    return (
      <div className="flex min-h-svh items-center justify-center p-6">
        <p>Redirecting to sign in…</p>
      </div>
    )
  }
  return (
    <AuthenticatedLayout>
      <Outlet />
    </AuthenticatedLayout>
  )
}
