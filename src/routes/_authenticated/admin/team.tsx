import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Copy, UserPlus } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useCurrentPerson, useSessionStore } from '@/stores/session-store'
import { SAMPLE_PEOPLE } from '@/domain/sample-data'
import { ACCESS_MATRIX, ROLE_META, roleCan, type Capability } from '@/domain/policy'
import { APP_ROLES, type AppRole } from '@/domain/types'
import { relativeTime } from '@/domain/money'
import { AppHeader } from '@/components/layout/app-header'
import { AccessDeniedState } from '@/components/decision/states'
import { PersonChip } from '@/components/decision/badges'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

/** People and access: everyone in the company, and what each person can do. */
export const Route = createFileRoute('/_authenticated/admin/team')({
  component: TeamPage,
})

const CAPABILITIES: Capability[] = [
  'create_case',
  'upload_data',
  'clean_data',
  'view_findings',
  'propose_action',
  'approve_action',
  'mark_received',
  'read_ledger',
  'read_audit',
  'export_report',
  'invite_people',
]

function TeamPage() {
  const { t } = useI18n()
  const person = useCurrentPerson()
  const invitations = useSessionStore((s) => s.invitations)
  const invitePerson = useSessionStore((s) => s.invitePerson)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<AppRole>('analyst')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!person || !roleCan(person.role, 'invite_people')) {
    return (
      <>
        <AppHeader title={t('admin.people')} />
        <AccessDeniedState />
      </>
    )
  }

  return (
    <>
      <AppHeader title={t('admin.people')} />
      <div className="space-y-6">
        <p className="text-sm text-muted-foreground">{t('admin.people.intro')}</p>

        <Card>
          <CardHeader>
            <CardTitle>{t('admin.people.invite')}</CardTitle>
            <CardDescription>{t('auth.companyCreated')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="invite-email">{t('admin.people.email')}</Label>
                <Input
                  id="invite-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="invite-role">{t('admin.people.role')}</Label>
                <Select value={role} onValueChange={(v) => setRole(v as AppRole)}>
                  <SelectTrigger id="invite-role" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {APP_ROLES.map((r) => (
                      <SelectItem key={r} value={r}>
                        {t(`role.${r}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {message ? (
              <p role="status" className="text-sm text-success">
                {message}
              </p>
            ) : null}
            {error ? (
              <p role="alert" className="text-sm font-medium text-destructive">
                {error}
              </p>
            ) : null}
            <Button
              onClick={() => {
                const result = invitePerson(email, role)
                if (!result.ok) {
                  setError(result.error ?? null)
                  setMessage(null)
                  return
                }
                setError(null)
                setEmail('')
                setMessage(t('admin.people.invited'))
              }}
            >
              <UserPlus aria-hidden="true" />
              {t('admin.people.send')}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('admin.people.invitations')}</CardTitle>
          </CardHeader>
          <CardContent>
            {invitations.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('admin.people.none')}</p>
            ) : (
              <ul className="space-y-2">
                {invitations.map((inv) => {
                  const expired = new Date(inv.expiresAt).getTime() < Date.now()
                  return (
                    <li key={inv.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm">
                      <span className="font-medium break-anywhere">{inv.email}</span>
                      <Badge variant="outline">{t(`role.${inv.role}`)}</Badge>
                      <span className="text-xs text-muted-foreground">
                        {t('admin.people.expires', { when: relativeTime(inv.expiresAt) })}
                      </span>
                      {inv.used ? <Badge>{t('admin.people.used')}</Badge> : null}
                      {expired && !inv.used ? (
                        <Badge variant="secondary">{t('admin.people.expired')}</Badge>
                      ) : null}
                      {!inv.used && !expired ? <CopyInviteLink token={inv.token} /> : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('team.title')}</CardTitle>
            <CardDescription>{t('team.intro')}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-3 md:grid-cols-2">
              {SAMPLE_PEOPLE.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <PersonChip name={p.name} initials={p.initials} role={p.role} />
                  <span className="text-xs text-muted-foreground">{p.team ?? '—'}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('team.access')}</CardTitle>
            <CardDescription>
              {['none', 'view', 'comment', 'edit', 'approve']
                .map((a) => t(`access.${a}`))
                .join(' · ')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="table-scroll">
              <table className="w-full text-sm">
                <caption className="sr-only">{t('team.access')}</caption>
                <thead>
                  <tr className="border-b text-start">
                    <th scope="col" className="p-2 text-start font-medium">
                      {t('team.role')}
                    </th>
                    {CAPABILITIES.map((c) => (
                      <th key={c} scope="col" className="p-2 text-start font-medium">
                        {t(`capability.${c}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {APP_ROLES.map((r) => (
                    <tr key={r} className="border-b last:border-0">
                      <th scope="row" className="p-2 text-start font-medium">
                        {ROLE_META[r].label}
                      </th>
                      {CAPABILITIES.map((c) => (
                        <td key={c} className="p-2">
                          <span className={roleCan(r, c) ? 'text-success' : 'text-muted-foreground'}>
                            {ACCESS_MATRIX[c][r] ? '✓' : '—'}
                          </span>
                          <span className="sr-only">
                            {ACCESS_MATRIX[c][r] ? 'allowed' : 'not allowed'}
                          </span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  )
}

/** Copies the one-time invitation link so it can be sent to the new person. */
function CopyInviteLink({ token }: { token: string }) {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    const url = `${window.location.origin}/invite/${token}`
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard can be blocked; the link still works if typed by hand.
    }
  }
  return (
    <Button variant="ghost" size="sm" onClick={copy}>
      <Copy aria-hidden="true" className="size-3" />
      {copied ? t('admin.people.copied') : t('admin.people.copyLink')}
    </Button>
  )
}


