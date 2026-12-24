import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight, BellRing, Plus } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useCurrentPerson, useSessionStore, useVisibleCases } from '@/stores/session-store'
import { attentionFor } from '@/domain/policy'
import { relativeTime, totalTriple, formatBillions } from '@/domain/money'
import { personById } from '@/domain/sample-data'
import { AppHeader } from '@/components/layout/app-header'
import { Amounts, AmountsInline } from '@/components/decision/amounts'
import { SampleBadge, StageBadge, PersonChip } from '@/components/decision/badges'
import { EmptyState, PageSkeleton } from '@/components/decision/states'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'

/**
 * The signed-in home screen.
 *
 * Role-aware: executives see approvals and totals, analysts see data and
 * findings to check, department users see only their team's work.
 */
export const Route = createFileRoute('/_authenticated/home')({
  component: HomePage,
})

function HomePage() {
  const { t } = useI18n()
  const person = useCurrentPerson()
  const cases = useVisibleCases()
  const notifications = useSessionStore((s) => s.notifications)
  const markRead = useSessionStore((s) => s.markNotificationsRead)
  const navigate = useNavigate()

  if (!person) return <PageSkeleton />

  const attention = attentionFor(person, cases, 3)
  const waitingOnMe = cases.filter((c) => c.waitingOnId === person.id)
  const totals = totalTriple(cases)
  const myNotifications = notifications.filter((n) => n.personId === person.id)

  return (
    <>
      <AppHeader
        title={t('home.title')}
        actions={
          <Button onClick={() => navigate({ to: '/cases', search: { stage: undefined, q: undefined } })}>
            <Plus aria-hidden="true" />
            {t('home.newCase')}
          </Button>
        }
      />

      <div className="space-y-8">
        {/* --------------------------------------------- what needs attention */}
        <section aria-labelledby="attention-heading">
          <h2 id="attention-heading" className="text-lg font-semibold">
            {t('home.attention')}
          </h2>
          {attention.length === 0 ? (
            <EmptyState
              className="mt-3"
              title={t('home.attention.empty')}
              body={t('home.attention.empty')}
            />
          ) : (
            <ol className="mt-3 grid gap-3 md:grid-cols-3">
              {attention.map((item) => (
                <li key={`${item.caseId}-${item.reason}`}>
                  <Card className="h-full">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base leading-snug">
                        <Link
                          to="/cases/$caseId"
                          params={{ caseId: item.caseId }}
                          className="underline-offset-4 hover:underline"
                        >
                          {item.caseName}
                        </Link>
                      </CardTitle>
                      <CardDescription>
                        {t(`home.reason.${item.reason}`)}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm">{item.what}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {relativeTime(item.since)}
                      </p>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* ---------------------------------------------------- money summary */}
        <section aria-labelledby="money-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="money-heading" className="text-lg font-semibold">
              {t('money.summary')}
            </h2>
            <p className="text-xs text-muted-foreground">{t('money.threeAmounts')}</p>
          </div>
          <Amounts triple={totals} currency="NGN" className="mt-3" />
          <p className="mt-2 text-xs text-muted-foreground">{t('money.onlyReceivedCounts')}</p>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* ------------------------------------------------ waiting on me */}
          <section aria-labelledby="waiting-heading">
            <h2 id="waiting-heading" className="text-lg font-semibold">
              {t('home.waitingOnMe')}
            </h2>
            {waitingOnMe.length === 0 ? (
              <EmptyState className="mt-3" title={t('home.waitingOnMe.empty')} />
            ) : (
              <ul className="mt-3 space-y-3">
                {waitingOnMe.map((c) => (
                  <li key={c.id}>
                    <Card>
                      <CardContent className="flex flex-wrap items-center gap-3 p-4">
                        <div className="min-w-0 flex-1">
                          <Link
                            to="/cases/$caseId"
                            params={{ caseId: c.id }}
                            className="font-medium underline-offset-4 hover:underline"
                          >
                            {c.name}
                          </Link>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {c.waitingOnReason}
                          </p>
                          <AmountsInline triple={c.amounts} className="mt-2" />
                        </div>
                        <Button variant="outline" asChild>
                          <Link to="/cases/$caseId" params={{ caseId: c.id }}>
                            {t('common.view')}
                            <ArrowRight aria-hidden="true" />
                          </Link>
                        </Button>
                      </CardContent>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* ------------------------------------------------------ notices */}
          <section aria-labelledby="notices-heading">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="notices-heading" className="text-lg font-semibold">
                {t('settings.notifications')}
              </h2>
              {myNotifications.some((n) => !n.read) ? (
                <Button variant="ghost" size="sm" onClick={markRead}>
                  {t('common.done')}
                </Button>
              ) : null}
            </div>
            {myNotifications.length === 0 ? (
              <EmptyState className="mt-3" title={t('home.attention.empty')} />
            ) : (
              <ul className="mt-3 space-y-2">
                {myNotifications.slice(0, 5).map((n) => (
                  <li
                    key={n.id}
                    className="flex items-start gap-3 rounded-lg border bg-card p-3"
                  >
                    <BellRing
                      className={n.read ? 'size-4 text-muted-foreground' : 'size-4 text-primary'}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{n.title}</p>
                      <p className="text-sm text-muted-foreground">{n.body}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {relativeTime(n.at)}
                      </p>
                    </div>
                    {n.caseId ? (
                      <Button variant="ghost" size="sm" asChild>
                        <Link to="/cases/$caseId" params={{ caseId: n.caseId }}>
                          {t('common.view')}
                        </Link>
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* --------------------------------------------------- recent cases */}
        <section aria-labelledby="recent-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="recent-heading" className="text-lg font-semibold">
              {t('home.recent')}
            </h2>
            <Button variant="outline" size="sm" asChild>
              <Link to="/cases" search={{ stage: undefined, q: undefined }}>
                {t('cases.title')}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
          <ul className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {cases.slice(0, 6).map((c) => {
              const owner = personById(c.ownerId)
              return (
                <li key={c.id}>
                  <Card className="flex h-full flex-col">
                    <CardHeader className="pb-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <CardTitle className="text-base leading-snug">
                          <Link
                            to="/cases/$caseId"
                            params={{ caseId: c.id }}
                            className="underline-offset-4 hover:underline"
                          >
                            {c.name}
                          </Link>
                        </CardTitle>
                        {c.isSample ? <SampleBadge withTooltip={false} /> : null}
                      </div>
                      <CardDescription>{t(`sector.${c.sector}`)}</CardDescription>
                    </CardHeader>
                    <CardContent className="flex-1 space-y-3">
                      <StageBadge stage={c.stage} />
                      {owner ? (
                        <PersonChip
                          name={owner.name}
                          initials={owner.initials}
                          role={owner.role}
                        />
                      ) : null}
                      <AmountsInline triple={c.amounts} />
                    </CardContent>
                    <CardFooter className="justify-between">
                      <span className="text-xs text-muted-foreground">
                        {t('cases.lastActivity', { when: relativeTime(c.lastActivityAt) })}
                      </span>
                      {c.waitingOnId === person.id ? (
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                          {t('cases.waitingOnYou')}
                        </span>
                      ) : null}
                    </CardFooter>
                  </Card>
                </li>
              )
            })}
          </ul>
          <p className="mt-4 text-xs text-muted-foreground">
            {t('money.billions', { currency: 'NGN' })}{' '}
            {t('money.summary')}: {formatBillions(totals.identified, 'NGN')} ·{' '}
            {formatBillions(totals.approved, 'NGN')} · {formatBillions(totals.received, 'NGN')}
          </p>
        </section>
      </div>
    </>
  )
}
