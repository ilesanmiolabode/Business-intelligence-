import { createFileRoute } from '@tanstack/react-router'
import { ScrollText } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useCurrentPerson, useSessionStore } from '@/stores/session-store'
import { roleCan } from '@/domain/policy'
import { formatDateTime, relativeTime } from '@/domain/money'
import { AppHeader } from '@/components/layout/app-header'
import { AccessDeniedState, EmptyState } from '@/components/decision/states'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

/**
 * The audit trail.
 *
 * Append-only and hash-linked: sign-ins, access changes, uploads, exports,
 * approvals and settings changes. No edits and no deletes, even for an admin.
 */
export const Route = createFileRoute('/_authenticated/admin/audit')({
  component: AuditPage,
})

function AuditPage() {
  const { t } = useI18n()
  const person = useCurrentPerson()
  const audit = useSessionStore((s) => s.audit)

  if (!person || !roleCan(person.role, 'read_audit')) {
    return (
      <>
        <AppHeader title={t('admin.audit.title')} />
        <AccessDeniedState />
      </>
    )
  }

  return (
    <>
      <AppHeader title={t('admin.audit.title')} />
      <div className="space-y-6">
        <p className="text-sm text-muted-foreground">{t('admin.audit.intro')}</p>

        {audit.length === 0 ? (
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
                      <th scope="col" className="p-2 text-start font-medium">{t('admin.audit.what')}</th>
                      <th scope="col" className="p-2 text-start font-medium">{t('admin.audit.who')}</th>
                      <th scope="col" className="p-2 text-start font-medium">{t('admin.audit.from')}</th>
                      <th scope="col" className="p-2 text-start font-medium">{t('admin.audit.when')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audit.map((e) => (
                      <tr key={e.id} className="border-b last:border-0">
                        <td className="p-2">{e.what}</td>
                        <td className="p-2">{e.actorName}</td>
                        <td className="p-2 text-muted-foreground">{e.from}</td>
                        <td className="p-2 whitespace-nowrap text-muted-foreground">
                          <span title={formatDateTime(e.at)}>{relativeTime(e.at)}</span>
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
