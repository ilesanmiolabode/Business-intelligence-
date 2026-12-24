import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { AlertTriangle, KeyRound } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useSessionStore } from '@/stores/session-store'
import { isTotpCode } from '@/domain/password'
import { AuthLayout, FieldError } from '../auth-layout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/**
 * The second step (TOTP).
 *
 * A six-digit code from an authenticator app, asked for after the password.
 * Codes are single-use and time-limited, so a typed code cannot be replayed.
 */
export function Otp() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const enterSampleMode = useSessionStore((s) => s.enterSampleMode)

  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isTotpCode(code)) {
      setError(t('auth.error.codeLength'))
      return
    }
    setError(null)
    setBusy(true)
    await new Promise((r) => setTimeout(r, 250))
    setBusy(false)
    // Demo mode: the second step is shown and checked, but no code is verified
    // against a server. A real build verifies against the stored TOTP secret.
    enterSampleMode('p-ada')
    navigate({ to: '/home' })
  }

  return (
    <AuthLayout
      title={t('auth.secondStep')}
      description={t('auth.secondStepBody', { company: 'Sample Holdings Ltd' })}
      footer={
        <p className="text-center text-sm text-muted-foreground">
          <Link to="/sign-in" className="font-medium text-primary underline underline-offset-4">
            {t('auth.useAnother')}
          </Link>
        </p>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {error ? (
          <p role="alert" className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm font-medium text-destructive">
            <AlertTriangle className="size-4" aria-hidden="true" />
            {error}
          </p>
        ) : null}
        <div className="space-y-2">
          <Label htmlFor="code">{t('auth.code')}</Label>
          <Input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            value={code}
            aria-invalid={!!error}
            aria-describedby={error ? 'code-error' : 'code-help'}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="text-center text-2xl tracking-[0.5em]"
          />
          <FieldError id="code-error">{error}</FieldError>
          <p id="code-help" className="flex items-start gap-2 text-xs text-muted-foreground">
            <KeyRound className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {t('settings.security.secondStepHelp')}
          </p>
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? t('auth.verifying') : t('auth.verify')}
        </Button>
      </form>
    </AuthLayout>
  )
}
