import { useEffect, useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useI18n } from '@/i18n'
import { useSessionStore } from '@/stores/session-store'
import { canSeeCase, accessOnCase, teamsFor } from '@/domain/policy'
import { personById } from '@/domain/sample-data'
import { CASE_STAGES } from '@/domain/types'
import { AppHeader } from '@/components/layout/app-header'
import { SampleBadge, StageBadge } from '@/components/decision/badges'
import { Amounts } from '@/components/decision/amounts'
import { AccessDeniedState } from '@/components/decision/states'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  OverviewPanel,
  DataPanel,
  FindingsPanel,
  AnalysisPanel,
} from '@/features/case/panels-a'
import {
  ActionsPanel,
  LedgerPanel,
  TeamPanel,
  ActivityPanel,
  ReportPanel,
} from '@/features/case/panels-b'

/**
 * The case workspace.
 *
 * Everything about one piece of work lives here: its data, findings, analysis,
 * actions, the Decision Ledger, the team, the activity trail and the report.
 * Each tab shows a view built for the signed-in person's job.
 */
export const Route = createFileRoute('/_authenticated/cases/$caseId')({
  component: CaseWorkspace,
})

const TABS = [
  'overview',
  'data',
  'findings',
  'analysis',
  'actions',
  'ledger',
  'team',
  'activity',
  'report',
] as const

function CaseWorkspace() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { caseId } = Route.useParams()
  const cases = useSessionStore((s) => s.cases)
  const sampleMode = useSessionStore((s) => s.sampleMode)
  const viewingAsId = useSessionStore((s) => s.viewingAsId)
  const currentPersonId = useSessionStore((s) => s.currentPersonId)
  const setCaseStage = useSessionStore((s) => s.setCaseStage)
  const realPerson = useSessionStore((s) => s.realPerson)
  const loadRemoteCaseWorkspace = useSessionStore((s) => s.loadRemoteCaseWorkspace)
  const loadRemoteCaseLedger = useSessionStore((s) => s.loadRemoteCaseLedger)
  const [tab, setTab] = useState<string>('overview')

  const businessCase = cases.find((c) => c.id === caseId)
  const personId = sampleMode ? viewingAsId : currentPersonId
  /** A real account reads its own case; sample mode keeps the demo data. */
  const remoteMode = Boolean(realPerson) && !sampleMode

  // Pull this case's own findings, actions and files from the database. The
  // tabs render whatever has arrived; an empty case honestly shows "nothing
  // here yet" rather than a sample. The ledger is loaded separately because it
  // is checked by the database, not by the browser.
  useEffect(() => {
    if (remoteMode) {
      void loadRemoteCaseWorkspace(caseId)
      void loadRemoteCaseLedger(caseId)
    }
  }, [remoteMode, caseId, loadRemoteCaseWorkspace, loadRemoteCaseLedger])

  if (!businessCase) {
    return (
      <>
        <AppHeader title={t('cases.title')} />
        <AccessDeniedState
          title={t('workspace.notFound')}
          body={t('workspace.notFound.body')}
          action={
            <Button asChild>
              <Link to="/cases" search={{ stage: undefined, q: undefined }}>{t('workspace.backToCases')}</Link>
            </Button>
          }
        />
      </>
    )
  }

  // A person with no access to this case cannot open it at all.
  if (personId && !canSeeCase(personId, businessCase.members)) {
    return (
      <>
        <AppHeader title={businessCase.name} />
        <AccessDeniedState
          action={
            <Button asChild>
              <Link to="/cases" search={{ stage: undefined, q: undefined }}>{t('workspace.backToCases')}</Link>
            </Button>
          }
        />
      </>
    )
  }

  const owner = personById(businessCase.ownerId)
  const access = personId ? accessOnCase(personId, businessCase.members) : 'none'
  const coveredTeams = personId ? teamsFor(personId, businessCase.members) : []

  return (
    <>
      <AppHeader
        title={businessCase.name}
        actions={
          <Button variant="outline" size="sm" onClick={() => navigate({ to: '/cases', search: { stage: undefined, q: undefined } })}>
            <ArrowLeft aria-hidden="true" />
            {t('workspace.backToCases')}
          </Button>
        }
      />

      <div className="space-y-4">
        {businessCase.isSample ? <SampleBanner /> : null}

        <div className="flex flex-wrap items-center gap-2">
          <StageBadge stage={businessCase.stage} />
          {businessCase.isSample ? <SampleBadge /> : null}
          <Badge variant="outline">{t(`sector.${businessCase.sector}`)}</Badge>
          {owner ? (
            <span className="text-sm text-muted-foreground">
              {t('cases.detail.owner')}: {owner.name}
            </span>
          ) : null}
          <Badge variant="secondary">
            {t('team.access')}: {t(`access.${access}`)}
          </Badge>
          {coveredTeams.length > 0 ? (
            <Badge variant="outline">{coveredTeams.join(', ')}</Badge>
          ) : null}
        </div>

        <Amounts triple={businessCase.amounts} currency={businessCase.currency} />

        <StageControl
          stage={businessCase.stage}
          onAdvance={(next, reason) => setCaseStage(businessCase.id, next, reason)}
        />

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1">
            {TABS.map((key) => (
              <TabsTrigger key={key} value={key} className="min-h-11">
                {t(`workspace.tab.${key}`)}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="overview" className="mt-4">
            <OverviewPanel businessCase={businessCase} />
          </TabsContent>
          <TabsContent value="data" className="mt-4">
            <DataPanel businessCase={businessCase} />
          </TabsContent>
          <TabsContent value="findings" className="mt-4">
            <FindingsPanel businessCase={businessCase} />
          </TabsContent>
          <TabsContent value="analysis" className="mt-4">
            <AnalysisPanel businessCase={businessCase} />
          </TabsContent>
          <TabsContent value="actions" className="mt-4">
            <ActionsPanel businessCase={businessCase} />
          </TabsContent>
          <TabsContent value="ledger" className="mt-4">
            <LedgerPanel businessCase={businessCase} />
          </TabsContent>
          <TabsContent value="team" className="mt-4">
            <TeamPanel businessCase={businessCase} />
          </TabsContent>
          <TabsContent value="activity" className="mt-4">
            <ActivityPanel businessCase={businessCase} />
          </TabsContent>
          <TabsContent value="report" className="mt-4">
            <ReportPanel businessCase={businessCase} />
          </TabsContent>
        </Tabs>
      </div>

    </>
  )
}

function SampleBanner() {
  const { t } = useI18n()
  return (
    <div className="rounded-md border border-warning/40 bg-warning/10 p-3 text-sm">
      <span className="font-medium">{t('sample.mode')}. </span>
      {t('sample.mode.detail')}
    </div>
  )
}

function StageControl({
  stage,
  onAdvance,
}: {
  stage: string
  onAdvance: (next: (typeof CASE_STAGES)[number], reason: string) => Promise<{ ok: boolean; error?: string }>
}) {
  const { t } = useI18n()
  const index = CASE_STAGES.indexOf(stage as (typeof CASE_STAGES)[number])
  const next = CASE_STAGES[index + 1]
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const advance = async () => {
    if (!next) return
    setBusy(true)
    setError(null)
    const result = await onAdvance(next, reason.trim())
    if (!result.ok) setError(result.error ?? t('common.error'))
    else setReason('')
    setBusy(false)
  }

  return (
    <div className="rounded-md border border-border p-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1 space-y-1.5">
          <Label htmlFor="case-stage">{t('workspace.stage.label')}</Label>
          <select
            id="case-stage"
            value={stage}
            onChange={() => undefined}
            aria-describedby="case-stage-current"
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            {CASE_STAGES.map((key) => (
              <option key={key} value={key}>
                {t(`stage.${key}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-48 flex-1 space-y-1.5">
          <Label htmlFor="stage-reason">{t('workspace.stage.reason')}</Label>
          <input
            id="stage-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          />
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={!next || reason.trim().length === 0 || busy}
          onClick={() => void advance()}
        >
          {t('workspace.stage.advance')}
        </Button>
      </div>
      <p id="case-stage-current" className="mt-2 text-sm text-muted-foreground">
        {t('workspace.stage.current')}: {t(`stage.${stage}`)}
        {next ? ` → ${t(`stage.${next}`)}` : ''}
      </p>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
