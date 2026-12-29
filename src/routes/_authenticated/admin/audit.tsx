import { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { ScrollText } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useCurrentPerson, useSessionStore } from '@/stores/session-store'
import { roleCan } from '@/domain/policy'
import { formatDateTime, relativeTime } from '@/domain/money'
import { auditLabelKey, auditSubject } from '@/domain/audit'
import { loadAuditTrail, type AuditTrailRow } from '@/lib/data'
import { supabaseAuthEnabled } from '@/lib/auth'
import { AppHeader } from '@/components/layout/app-header'
import { AccessDeniedState, EmptyState } from '@/components/decision/states'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

/**
 * The audit trail.
 *
 * The rows come from `audit_events`, which the database writes in the same
 * transaction as the action it records (migration 0025), so what is shown here
 * is what happened rather than what this browser remembers. Rows cannot be
 * edited or deleted, even by an admin.
 *
 * Sample mode has no database, so it shows the in-browser demo trail instead.
 */
export const Route = createFileRoute('/_authenticated/admin/audit')({
  component: AuditPage,
})

interface Entry {
  key: string
  what: string
  who: string
  from: string
  at: string
}

function AuditPage() {
  const { t } = useI18n()
  const person = useCurrentPerson()
  const audit = useSessionStore((s) => s.audit)
  const [trail, setTrail] = useState<AuditTrailRow[] | null>(null)

  // Read the real trail once. The constant is module level, so it is not a
  // dependency that changes.
  useEffect(() => {
    if (!supabaseAuthEnabled) return
    let cancelled = false
    loadAuditTrail().then((rows) => {
      if (!cancelled) setTrail(rows)
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (!person || !roleCan(person.role, 'read_audit')) {
    return (
      <>
        <AppHeader title={t('admin.audit.title')} />
        <AccessDeniedState />
      </>
    )
  }

  const realTrail = supabaseAuthEnabled && trail !== null
  const entries: Entry[] = realTrail
    ? (trail ?? []).map((row) => {
        const subject = auditSubject(row.detail)
        const label = t(auditLabelKey(row.action))
        return {
          key: `${row.at}:${row.action}`,
          what: subject ? `${label}: ${subject}` : label,
          who: row.actorName,
          from: '',
          at: row.at,
        }
      })
    : audit.map((e) => ({
        key: e.id,
        what: e.what,
        who: e.actorName,
        from: e.from,
        at: e.at,
      }))

  return (
    <>
      <AppHeader title={t('admin.audit.title')} />
      <div className="space-y-6">
        <p className="text-sm text-muted-foreground">{t('admin.audit.intro')}</p>

        {supabaseAuthEnabled && trail === null ? (
          <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
        ) : entries.length === 0 ? (
          <EmptyState icon={ScrollText} title={t('admin.audit.empty')} />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>{t('admin.audit.title')}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="table-scroll">
                <table className="w-full text-sm">
                  <caption className="sr-only">{t('admin.audit.title')}</caption>
                  <thead>
                    <tr className="border-b text-start">
                      <th scope="col" className="p-2 text-start font-medium">
                        {t('admin.audit.what')}
                      </th>
                      <th scope="col" className="p-2 text-start font-medium">
                        {t('admin.audit.who')}
                      </th>
                      <th scope="col" className="p-2 text-start font-medium">
                        {t('admin.audit.from')}
                      </th>
                      <th scope="col" className="p-2 text-start font-medium">
                        {t('admin.audit.when')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((e) => (
                      <tr key={e.key} className="border-b last:border-0">
                        <td className="p-2">{e.what}</td>
                        <td className="p-2">{e.who}</td>
                        <td className="p-2 text-muted-foreground">{e.from}</td>
                        <td className="p-2 whitespace-nowrap text-muted-foreground">
                          <span title={formatDateTime(e.at)}>
                            {relativeTime(e.at)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  )
}
