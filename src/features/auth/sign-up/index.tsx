import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { AlertTriangle, ArrowRight, CheckCircle2 } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useSessionStore } from '@/stores/session-store'
import { checkPassword, isEmail, MIN_PASSWORD_LENGTH } from '@/domain/password'
import { SECTORS, type Sector } from '@/domain/types'
import { AuthLayout, FieldError } from '../auth-layout'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PasswordInput } from '@/components/password-input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  loadCurrentPerson,
  signUpWithSupabase,
  supabaseAuthEnabled,
} from '@/lib/auth'

/**
 * Sign up.
 *
 * Creating an account creates the company, the profile, the Admin role and an
 * audit entry in one safe step. In this build that step runs against the
 * browser store; the database migration `0001_foundation.sql` performs the
 * same step in one transaction.
 */
export function SignUp() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const signUp = useSessionStore((s) => s.signUp)
  const setRealPerson = useSessionStore((s) => s.setRealPerson)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [sector, setSector] = useState<Sector>('technology_services')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [created, setCreated] = useState(false)
  const [needsConfirmation, setNeedsConfirmation] = useState(false)
  const [busy, setBusy] = useState(false)

  const strength = checkPassword(password)

  const validate = () => {
    const next: Record<string, string> = {}
    if (!name.trim()) next.name = t('auth.error.nameRequired')
    if (!companyName.trim()) next.company = t('auth.error.companyRequired')
    if (!isEmail(email)) next.email = t('auth.error.emailInvalid')
    if (!strength.ok) next.password = strength.problems[0]
    if (password !== confirm) next.confirm = t('auth.error.passwordsDiffer')
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validate()) return
    setBusy(true)

    // Real account: create it in Supabase. The database trigger makes the
    // company, profile, Admin role and audit entry together.
    if (supabaseAuthEnabled) {
      const result = await signUpWithSupabase({ name, email, password, companyName })
      if (!result.ok) {
        setBusy(false)
        setErrors({ form: result.error ?? t('state.error.body') })
        return
      }
      if (result.needsConfirmation) {
        setNeedsConfirmation(true)
        setCreated(true)
        setBusy(false)
        return
      }
      // A session was returned at once (email confirmation is off): sign in.
      const person = await loadCurrentPerson()
      setBusy(false)
      if (person) {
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
      setCreated(true)
      return
    }

    // Demo path: create the account on the sample data in the browser.
    await new Promise((r) => setTimeout(r, 250))
    const result = signUp({ name, email, password, companyName, sector })
    setBusy(false)
    if (!result.ok) {
      setErrors({ form: result.error ?? t('state.error.body') })
      return
    }
    setCreated(true)
  }

  if (created) {
    return (
      <AuthLayout
        title={needsConfirmation ? t('auth.checkEmail') : t('auth.companyCreated')}
      >
        <div className="space-y-4">
          <p className="flex items-start gap-2 rounded-lg border border-success/40 bg-success/5 p-3 text-sm">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
            <span>
              {needsConfirmation
                ? t('auth.confirmEmailBody')
                : `${companyName} · ${name} · ${t('role.admin')}`}
            </span>
          </p>
          <p className="text-sm text-muted-foreground">{t('auth.auditNote')}</p>
          {needsConfirmation ? (
            <Button className="w-full" onClick={() => navigate({ to: '/sign-in' })}>
              {t('auth.signIn')}
              <ArrowRight aria-hidden="true" />
            </Button>
          ) : (
            <Button className="w-full" onClick={() => navigate({ to: '/home' })}>
              {t('common.next')}
              <ArrowRight aria-hidden="true" />
            </Button>
          )}
        </div>
      </AuthLayout>
    )
  }

  const errorList = Object.entries(errors).filter(([k]) => k !== 'form')

  return (
    <AuthLayout
      title={t('auth.signUp')}
      description={t('auth.demoNote')}
      footer={
        <p className="text-center text-sm text-muted-foreground">
          {t('auth.haveAccount')}{' '}
          <Link to="/sign-in" className="font-medium text-primary underline underline-offset-4">
            {t('auth.signIn')}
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

        {errors.form ? (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm font-medium text-destructive">
            {errors.form}
          </p>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="name">{t('auth.fullName')}</Label>
          <Input
            id="name"
            autoComplete="name"
            required
            value={name}
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? 'name-error' : undefined}
            onChange={(e) => setName(e.target.value)}
          />
          <FieldError id="name-error">{errors.name}</FieldError>
        </div>

        <div className="space-y-2">
          <Label htmlFor="email">{t('auth.email')}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'email-error' : undefined}
            onChange={(e) => setEmail(e.target.value)}
          />
          <FieldError id="email-error">{errors.email}</FieldError>
        </div>

        <div className="space-y-2">
          <Label htmlFor="company">{t('auth.companyName')}</Label>
          <Input
            id="company"
            required
            value={companyName}
            aria-invalid={!!errors.company}
            aria-describedby={errors.company ? 'company-error' : undefined}
            onChange={(e) => setCompanyName(e.target.value)}
          />
          <FieldError id="company-error">{errors.company}</FieldError>
        </div>

        <div className="space-y-2">
          <Label htmlFor="sector">{t('auth.sector')}</Label>
          <Select value={sector} onValueChange={(v) => setSector(v as Sector)}>
            <SelectTrigger id="sector" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SECTORS.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`sector.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">{t('auth.password')}</Label>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            required
            value={password}
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? 'password-error' : 'password-help'}
            onChange={(e) => setPassword(e.target.value)}
          />
          <FieldError id="password-error">{errors.password}</FieldError>
          <div id="password-help">
            <p className="text-xs text-muted-foreground">
              {t('auth.passwordRules')} ({MIN_PASSWORD_LENGTH}+)
            </p>
            {password ? (
              <div className="mt-2">
                <div
                  className="flex gap-1"
                  role="progressbar"
                  aria-valuenow={strength.score}
                  aria-valuemin={0}
                  aria-valuemax={4}
                  aria-label={t(`auth.strength.${strength.label}`)}
                >
                  {[0, 1, 2, 3].map((i) => (
                    <span
                      key={i}
                      className={`h-1.5 flex-1 rounded-full ${
                        i < strength.score
                          ? strength.score <= 1
                            ? 'bg-destructive'
                            : strength.score === 2
                              ? 'bg-warning'
                              : 'bg-success'
                          : 'bg-muted'
                      }`}
                    />
                  ))}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t(`auth.strength.${strength.label}`)}
                </p>
                {strength.problems.length > 0 ? (
                  <ul className="mt-1 list-disc ps-5 text-xs text-destructive">
                    {strength.problems.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirm">{t('auth.confirmPassword')}</Label>
          <PasswordInput
            id="confirm"
            autoComplete="new-password"
            required
            value={confirm}
            aria-invalid={!!errors.confirm}
            aria-describedby={errors.confirm ? 'confirm-error' : undefined}
            onChange={(e) => setConfirm(e.target.value)}
          />
          <FieldError id="confirm-error">{errors.confirm}</FieldError>
        </div>

        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? t('auth.creating') : t('auth.createAccount')}
          {!busy ? <ArrowRight aria-hidden="true" /> : null}
        </Button>

        <p className="text-xs text-muted-foreground">{t('auth.auditNote')}</p>
      </form>
    </AuthLayout>
  )
}
