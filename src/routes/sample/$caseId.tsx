import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, Lock } from 'lucide-react'
import { useI18n } from '@/i18n'
import { SAMPLE_CASES, personById } from '@/domain/sample-data'
import { formatBillions } from '@/domain/money'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { SampleBadge, SampleFigureNote, StageBadge, StageTrack, PersonChip } from '@/components/decision/badges'
import { ReadOnlyNote } from '@/components/decision/sample-mode'
import { Amounts } from '@/components/decision/amounts'
import { EmptyState } from '@/components/decision/states'
import { ACCESS_META, ROLE_META } from '@/domain/policy'

/**
 * A public, read-only view of one sample case.
 *
 * No account is needed and nothing here can be changed. Sample mode never
 * mixes with real company information.
 */
export const Route = createFileRoute('/sample/$caseId')({
  component: SampleCasePage,
})

function SampleCasePage() {
  const { t } = useI18n()
  const { caseId } = Route.useParams()
  const businessCase = SAMPLE_CASES.find((c) => c.id === caseId)

  if (!businessCase) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <EmptyState
          title={t('workspace.notFound')}
          body={t('workspace.notFound.body')}
          action={
            <Button asChild>
              <Link to="/">{t('common.back')}</Link>
            </Button>
          }
        />
      </div>
    )
  }

  const owner = personById(businessCase.ownerId)
  const members = businessCase.members.filter((m) => m.access !== 'none')

  return (
    <div className="flex min-h-svh flex-col bg-muted/30">
      <header className="border-b bg-background">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-3 px-4 py-3">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/">
              <ArrowLeft aria-hidden="true" />
              {t('common.back')}
            </Link>
          </Button>
          <span className="font-semibold">{t('brand.name')}</span>
          <SampleBadge className="ms-auto" />
          <ReadOnlyNote className="hidden sm:inline-flex" />
        </div>
      </header>

      <main id="content" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-semibold md:text-3xl">{businessCase.name}</h1>
            <p className="mt-2 max-w-2xl text-muted-foreground">{businessCase.summary}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StageBadge stage={businessCase.stage} />
            <span className="rounded-full border bg-card px-3 py-1 text-sm">
              {t(`sector.${businessCase.sector}`)}
            </span>
            {owner ? (
              <PersonChip name={owner.name} initials={owner.initials} role={owner.role} />
            ) : null}
          </div>

          <SampleFigureNote />

          <Card>
            <CardHeader>
              <CardTitle>{t('workspace.stageProgress')}</CardTitle>
            </CardHeader>
            <CardContent>
              <StageTrack stage={businessCase.stage} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('money.summary')}</CardTitle>
              <CardDescription>{t('money.threeAmounts')}</CardDescription>
            </CardHeader>
            <CardContent>
              <Amounts triple={businessCase.amounts} currency={businessCase.currency} />
              <p className="mt-3 text-xs text-muted-foreground">{t('money.onlyReceivedCounts')}</p>
            </CardContent>
          </Card>

          <Tabs defaultValue="figures">
            <TabsList className="h-auto w-full flex-wrap justify-start gap-1">
              <TabsTrigger value="figures" className="min-h-11">
                {t('welcome.samples')}
              </TabsTrigger>
              <TabsTrigger value="team" className="min-h-11">
                {t('team.title')}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="figures" className="mt-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {businessCase.publicFigures?.map((f) => (
                  <Card key={f.id}>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">{f.label}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="flex flex-wrap items-baseline gap-2 tabular-nums">
                        <span className="text-muted-foreground line-through">
                          {formatBillions(f.earlier, f.currency)}
                        </span>
                        <span aria-hidden="true">→</span>
                        <span className="text-lg font-semibold">
                          {formatBillions(f.later, f.currency)}
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {f.asOfEarlier} to {f.asOfLater}
                        {f.note ? `. ${f.note}` : ''}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Arrows mean earlier to later values, not money recovered.
              </p>
            </TabsContent>

            <TabsContent value="team" className="mt-4">
              <Card>
                <CardHeader>
                  <CardTitle>{t('team.title')}</CardTitle>
                  <CardDescription>{t('team.intro')}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="table-scroll">
                    <table className="w-full text-sm">
                      <caption className="sr-only">{t('team.title')}</caption>
                      <thead>
                        <tr className="border-b text-start">
                          <th scope="col" className="p-2 text-start font-medium">{t('team.person')}</th>
                          <th scope="col" className="p-2 text-start font-medium">{t('team.role')}</th>
                          <th scope="col" className="p-2 text-start font-medium">{t('team.access')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {members.map((m) => {
                          const p = personById(m.personId)
                          if (!p) return null
                          return (
                            <tr key={m.personId} className="border-b last:border-0">
                              <td className="p-2">
                                <PersonChip name={p.name} initials={p.initials} />
                              </td>
                              <td className="p-2">
                                {ROLE_META[p.role].label}
                                <p className="text-xs text-muted-foreground">
                                  {ROLE_META[p.role].summary}
                                </p>
                              </td>
                              <td className="p-2">
                                {t(`access.${m.access}`)}
                                <p className="text-xs text-muted-foreground">
                                  {ACCESS_META[m.access].summary}
                                </p>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
            <Lock className="size-5 text-muted-foreground" aria-hidden="true" />
            <p className="flex-1 text-sm text-muted-foreground">
              {t('sample.readOnly')} {t('sample.notReal')}
            </p>
            <Button asChild>
              <Link to="/sign-in">{t('welcome.signIn')}</Link>
            </Button>
          </div>
        </div>
      </main>

      <footer className="border-t bg-background">
        <div className="mx-auto w-full max-w-5xl px-4 py-6 text-sm text-muted-foreground">
          {t('common.sampleLong')} {t('common.nothingProven')}
        </div>
      </footer>
    </div>
  )
}
