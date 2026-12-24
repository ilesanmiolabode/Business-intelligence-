import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertTriangle, MailCheck } from 'lucide-react'
import { useI18n } from '@/i18n'
import { isEmail } from '@/domain/password'
import { AuthLayout, FieldError } from '../auth-layout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/**
 * Password reset.
 *
 * The message never says whether an address has an account, so the page cannot
 * be used to find out who uses Decision Layer.
 */
export function ForgotPassword() {
  const { t } = useI18n()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isEmail(email)) {
      setError(t('auth.error.emailInvalid'))
      return
    }
    setError(null)
    setBusy(true)
    await new Promise((r) => setTimeout(r, 200))
    setBusy(false)
    setSent(true)
  }

  if (sent) {
    return (
      <AuthLayout
        title={t('auth.checkEmail')}
        footer={
          <p className="text-center text-sm text-muted-foreground">
            <Link to="/sign-in" className="font-medium text-primary underline underline-offset-4">
              {t('auth.back')}
            </Link>
          </p>
        }
      >
        <div className="space-y-3">
          <p className="flex items-start gap-2 rounded-lg border bg-muted p-3 text-sm">
            <MailCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <span>{t('auth.resetSent')}</span>
          </p>
          <p className="text-sm text-muted-foreground">{t('auth.checkEmailBody')}</p>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title={t('auth.forgot')}
      footer={
        <p className="text-center text-sm text-muted-foreground">
          <Link to="/sign-in" className="font-medium text-primary underline underline-offset-4">
            {t('auth.back')}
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
          <Label htmlFor="email">{t('auth.email')}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            aria-invalid={!!error}
            aria-describedby={error ? 'email-error' : undefined}
            onChange={(e) => setEmail(e.target.value)}
          />
          <FieldError id="email-error">{error}</FieldError>
        </div>
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? t('common.loading') : t('auth.sendReset')}
        </Button>
      </form>
    </AuthLayout>
  )
}
