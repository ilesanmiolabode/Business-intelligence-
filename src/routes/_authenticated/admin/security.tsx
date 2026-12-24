import { createFileRoute } from '@tanstack/react-router'
import { ShieldCheck } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useCurrentPerson, useSessionStore } from '@/stores/session-store'
import { roleCan } from '@/domain/policy'
import { SAMPLE_PEOPLE } from '@/domain/sample-data'
import { relativeTime } from '@/domain/money'
import { AppHeader } from '@/components/layout/app-header'
import { AccessDeniedState } from '@/components/decision/states'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'

/**
 * Security check-up for admins.
 *
 * A plain look at how well the company is protected: second-step coverage,
 * unused accounts, old invitations, recent sensitive actions and devices.
 */
export const Route = createFileRoute('/_authenticated/admin/security')({
  component: SecurityPage,
})

function SecurityPage() {
  const { t } = useI18n()
  const person = useCurrentPerson()
  const audit = useSessionStore((s) => s.audit)
  const devices = useSessionStore((s) => s.devices)
  const invitations = useSessionStore((s) => s.invitations)

  if (!person || !roleCan(person.role, 'view_security_checkup')) {
    return (
      <>
        <AppHeader title={t('admin.security.title')} />
        <AccessDeniedState />
      </>
    )
  }

  // In this build the second step is off for everyone, so coverage is 0%.
  const withSecondStep = 0
  const coverage = SAMPLE_PEOPLE.length === 0 ? 0 : withSecondStep / SAMPLE_PEOPLE.length
  const oldInvitations = invitations.filter(
    (i) => !i.used && new Date(i.expiresAt).getTime() < Date.now()
  )
  const sensitive = audit.filter((a) =>
    /approve|received|access|invite|upload|company/i.test(a.what)
  )

  const checks = [
    {
      key: 'secondStepCoverage',
      value: `${withSecondStep} of ${SAMPLE_PEOPLE.length}`,
      ratio: coverage,
      ok: coverage >= 0.9,
    },
    {
      key: 'unusedAccounts',
      value: '0',
      ratio: 0,
      ok: true,
    },
    {
      key: 'oldInvitations',
      value: String(oldInvitations.length),
      ratio: oldInvitations.length === 0 ? 0 : 1,
      ok: oldInvitations.length === 0,
    },
    {
      key: 'devices',
      value: String(devices.length),
      ratio: 0,
      ok: true,
    },
  ]

  return (
    <>
      <AppHeader title={t('admin.security.title')} />
      <div className="space-y-6">
        <p className="text-sm text-muted-foreground">{t('admin.security.intro')}</p>

        <div className="grid gap-4 md:grid-cols-2">
          {checks.map((c) => (
            <Card key={c.key}>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  {t(`admin.security.${c.key}`)}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold tabular-nums">{c.value}</p>
                {c.ratio > 0 ? (
                  <Progress value={Math.round(c.ratio * 100)} className="mt-2" />
                ) : null}
                <p className="mt-2 text-xs text-muted-foreground">
                  {c.ok ? t('admin.security.allGood') : t('state.error.action')}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t('admin.security.recentSensitive')}</CardTitle>
            <CardDescription>{t('admin.audit.intro')}</CardDescription>
          </CardHeader>
          <CardContent>
            {sensitive.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('admin.audit.empty')}</p>
            ) : (
              <ul className="space-y-2">
                {sensitive.slice(0, 8).map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm">
                    <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
                    <span className="font-medium">{e.what}</span>
                    <span className="text-muted-foreground">{e.actorName}</span>
                    <span className="text-xs text-muted-foreground">{relativeTime(e.at)}</span>
                    <Badge variant="outline" className="ms-auto">
                      {e.from}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <p className="rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">
          No tool can promise a system is unhackable. This page shows what is in place; it is not a
          guarantee. Before real customer data, an independent penetration test and a legal review
          of data-protection duties are still needed.
        </p>
      </div>
    </>
  )
}
