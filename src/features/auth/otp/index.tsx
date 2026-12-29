import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertTriangle, KeyRound } from 'lucide-react'
import { useI18n } from '@/i18n'
import { isTotpCode } from '@/domain/password'
import { AuthLayout, FieldError } from '../auth-layout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/**
 * The second step (TOTP).
 *
 * Two-factor is switched on in the authentication service, but checking a code
 * against it is not wired into this app yet. A code typed here therefore cannot
 * authenticate anyone, and this page must never hand out a session: it used to
 * call `enterSampleMode`, which meant any visitor who reached this URL and typed
 * six arbitrary digits became a signed-in administrator. That is a way around
 * sign-in entirely, not a demo convenience, so the grant is gone.
 *
 * Until verification is built, the page says plainly that the second step is
 * unavailable and sends the person to sign in.
 */
export function Otp() {
  const { t } = useI18n()

  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [unavailable, setUnavailable] = useState(false)

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!isTotpCode(code)) {
      setError(t('auth.error.codeLength'))
      return
    }
    setError(null)
    // Deliberately does nothing else. There is no server check to call, and a
    // session must not be granted on the strength of six digits typed here.
    setUnavailable(true)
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
        {unavailable ? (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm font-medium text-destructive"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('auth.secondStepUnavailable')}
          </p>
        ) : null}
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
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, '').slice(0, 6))
              setUnavailable(false)
            }}
            className="text-center text-2xl tracking-[0.5em]"
          />
          <FieldError id="code-error">{error}</FieldError>
          <p id="code-help" className="flex items-start gap-2 text-xs text-muted-foreground">
            <KeyRound className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {t('settings.security.secondStepHelp')}
          </p>
        </div>
        <Button type="submit" className="w-full">
          {t('auth.verify')}
        </Button>
      </form>
    </AuthLayout>
  )
}
