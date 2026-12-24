import { useState } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import { useSessionStore } from '@/stores/session-store'
import { AuthLayout } from '../auth-layout'
import { Button } from '@/components/ui/button'

/**
 * Accept an invitation.
 *
 * A link a company admin sends to a new person. It works once: the first use
 * signs the person in and spends the link, and a second use is refused. An
 * unused link expires after seven days.
 */
export function Invite() {
  const { token } = useParams({ from: '/(auth)/invite/$token' })
  const { t } = useI18n()
  const navigate = useNavigate()
  const accept = useSessionStore((s) => s.acceptInvitation)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const onAccept = async () => {
    setBusy(true)
    setError(null)
    // A short pause so the button state is visible, as it would be on a network.
    await new Promise((r) => setTimeout(r, 250))
    const result = accept(token)
    setBusy(false)
    if (!result.ok) {
      setError(result.error ?? t('invite.invalid'))
      return
    }
    navigate({ to: '/home' })
  }

  return (
    <AuthLayout title={t('invite.title')} description={t('invite.description')}>
      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm font-medium text-destructive"
        >
          {error}
        </p>
      ) : null}
      <Button className="w-full" onClick={onAccept} disabled={busy}>
        {busy ? t('invite.accepting') : t('invite.accept')}
      </Button>
    </AuthLayout>
  )
}
