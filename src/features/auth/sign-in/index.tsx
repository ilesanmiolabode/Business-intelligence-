import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { AlertTriangle, ArrowRight } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useSessionStore } from '@/stores/session-store'
import { AuthLayout, FieldError } from '../auth-layout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PasswordInput } from '@/components/password-input'
import { IDLE_MINUTES } from '@/hooks/use-idle-sign-out'
import {
  loadCurrentPerson,
  signInWithSupabase,
  supabaseAuthEnabled,
} from '@/lib/auth'

/**
 * Sign in.
 *
 * A separate, simple page reached from the welcome page. Clear messages, a
 * password reset link, and a second step (TOTP) for accounts that have it on.
 */
export function SignIn() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const signIn = useSessionStore((s) => s.signIn)
  const setRealPerson = useSessionStore((s) => s.setRealPerson)
  const signedOutReason = useSessionStore((s) => s.signedOutReason)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const validate = () => {
    const next: Record<string, string> = {}
    if (!email.trim()) next.email = t('auth.error.emailRequired')
    else if (!email.includes('@')) next.email = t('auth.error.emailInvalid')
    if (!password) next.password = t('auth.error.passwordRequired')
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!validate()) return
    setBusy(true)

    // Real account: authenticate with Supabase, then load the person from the database.
    if (supabaseAuthEnabled) {
      const auth = await signInWithSupabase(email, password)
      if (!auth.ok) {
        setBusy(false)
        setFormError(auth.error ?? t('auth.error.invalidCredentials'))
        return
      }
      const person = await loadCurrentPerson()
      setBusy(false)
      if (!person) {
        setFormError(t('auth.error.invalidCredentials'))
        return
      }
      setRealPerson({
        id: person.id,
        name: person.name,
        email: person.email,
        role: person.role,
        title: t(`role.${person.role}`),
        initials: person.name
          .split(/\s+/)
          .map((p) => p[0])
          .join('')
          .slice(0, 2)
          .toUpperCase(),
      })
      navigate({ to: '/home' })
      return
    }

    // Demo path: sign in on the sample data held in the browser.
    // A short pause so the button state is visible, as it would be on a network.
    await new Promise((r) => setTimeout(r, 250))
    const result = signIn(email, password)
    setBusy(false)
    if (!result.ok) {
      setFormError(result.error ?? t('auth.error.invalidCredentials'))
      return
    }
    navigate({ to: '/home' })
  }

  const errorList = Object.entries(errors)

  return (
    <AuthLayout
      title={t('auth.signIn')}
      description={t('auth.demoNote')}
      footer={
        <p className="text-center text-sm text-muted-foreground">
          {t('auth.noAccount')}{' '}
          <Link to="/sign-up" className="font-medium text-primary underline underline-offset-4">
            {t('auth.createAccount')}
          </Link>
        </p>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {errorList.length > 0 ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm"
          >
            <p className="flex items-center gap-2 font-medium text-destructive">
              <AlertTriangle className="size-4" aria-hidden="true" />
              {t('a11y.errorSummary')}
            </p>
            <ul className="mt-1 list-disc ps-5 text-destructive">
              {errorList.map(([field, message]) => (
                <li key={field}>
                  <a href={`#${field}`} className="underline underline-offset-2">
                    {message}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {formError ? (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm font-medium text-destructive">
            {formError}
          </p>
        ) : null}

        {signedOutReason === 'inactivity' ? (
          <p className="rounded-lg border bg-muted p-3 text-sm text-muted-foreground">
            {t('auth.signedOutInactivity', { minutes: IDLE_MINUTES })}
          </p>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="email">{t('auth.email')}</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'email-error' : undefined}
            onChange={(e) => setEmail(e.target.value)}
          />
          <FieldError id="email-error">{errors.email}</FieldError>
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">{t('auth.password')}</Label>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? 'password-error' : undefined}
            onChange={(e) => setPassword(e.target.value)}
          />
          <FieldError id="password-error">{errors.password}</FieldError>
          <p className="text-xs text-muted-foreground">{t('auth.passwordRules')}</p>
        </div>

        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? t('auth.signingIn') : t('auth.signIn')}
          {!busy ? <ArrowRight aria-hidden="true" /> : null}
        </Button>

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <Link to="/forgot-password" className="text-primary underline underline-offset-4">
            {t('auth.forgot')}
          </Link>
          <Link to="/otp" className="text-primary underline underline-offset-4">
            {t('auth.secondStep')}
          </Link>
        </div>
      </form>
    </AuthLayout>
  )
}
