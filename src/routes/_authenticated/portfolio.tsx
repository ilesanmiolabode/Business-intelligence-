import { createFileRoute, Link } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import { useCurrentPerson, useVisibleCases } from '@/stores/session-store'
import { roleCan } from '@/domain/policy'
import { totalTriple } from '@/domain/money'
import { personById } from '@/domain/sample-data'
import { CASE_STAGES } from '@/domain/types'
import { AppHeader } from '@/components/layout/app-header'
import { Amounts, AmountsInline } from '@/components/decision/amounts'
import { SampleBadge, StageBadge } from '@/components/decision/badges'
import { AccessDeniedState, EmptyState } from '@/components/decision/states'
import { BarChart } from '@/components/decision/chart'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

/** All cases at a glance, for executives and admins. */
export const Route = createFileRoute('/_authenticated/portfolio')({
  component: PortfolioPage,
})

function PortfolioPage() {
  const { t } = useI18n()
  const person = useCurrentPerson()
  const cases = useVisibleCases()

  if (!person || !roleCan(person.role, 'view_portfolio')) {
    return (
      <>
        <AppHeader title={t('portfolio.title')} />
        <AccessDeniedState />
      </>
    )
  }

  const totals = totalTriple(cases)
  const byStage = CASE_STAGES.map((s) => ({
    key: s,
    label: t(`stage.${s}`),
    value: cases.filter((c) => c.stage === s).length,
    pattern: 'solid' as const,
  }))

  const bySector = Array.from(new Set(cases.map((c) => c.sector))).map((s, i) => ({
    key: s,
    label: t(`sector.${s}`),
    value: cases.filter((c) => c.sector === s).length,
    pattern: (['solid', 'diagonal', 'dots', 'cross', 'horizontal'] as const)[i % 5],
  }))

  return (
    <>
      <AppHeader title={t('portfolio.title')} />
      <div className="space-y-6">
        <p className="text-sm text-muted-foreground">{t('portfolio.intro')}</p>

        <Amounts triple={totals} currency="NGN" />

        {cases.length === 0 ? (
          <EmptyState title={t('portfolio.empty')} />
        ) : (
          <>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>{t('portfolio.byStage')}</CardTitle>
                </CardHeader>
                <CardContent>
                  <BarChart
                    caption={t('portfolio.byStage')}
                    reading={`${cases.length} cases across ${CASE_STAGES.length} stages.`}
                    unit="cases"
                    series={byStage}
                  />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>{t('portfolio.bySector')}</CardTitle>
                </CardHeader>
                <CardContent>
                  <BarChart
                    caption={t('portfolio.bySector')}
                    reading={`${cases.length} cases across ${bySector.length} sectors.`}
                    unit="cases"
                    series={bySector}
                  />
                </CardContent>
              </Card>
            </div>

            <div className="table-scroll rounded-xl border bg-card">
              <table className="w-full text-sm">
                <caption className="sr-only">{t('portfolio.title')}</caption>
                <thead>
                  <tr className="border-b text-start">
                    <th scope="col" className="p-3 text-start font-medium">{t('cases.title')}</th>
                    <th scope="col" className="p-3 text-start font-medium">{t('cases.detail.stage')}</th>
                    <th scope="col" className="p-3 text-start font-medium">{t('cases.detail.owner')}</th>
                    <th scope="col" className="p-3 text-start font-medium">{t('money.summary')}</th>
                    <th scope="col" className="p-3 text-start font-medium">
                      <span className="sr-only">{t('common.view')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {cases.map((c) => {
                    const owner = personById(c.ownerId)
                    return (
                      <tr key={c.id} className="border-b last:border-0">
                        <td className="p-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{c.name}</span>
                            {c.isSample ? <SampleBadge withTooltip={false} /> : null}
                          </div>
                        </td>
                        <td className="p-3">
                          <StageBadge stage={c.stage} />
                        </td>
                        <td className="p-3">{owner?.name ?? '—'}</td>
                        <td className="p-3">
                          <AmountsInline triple={c.amounts} />
                        </td>
                        <td className="p-3">
                          <Link
                            to="/cases/$caseId"
                            params={{ caseId: c.id }}
                            className="text-primary underline underline-offset-4"
                          >
                            {t('cases.open')}
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </>
  )
}
