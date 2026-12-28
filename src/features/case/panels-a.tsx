import { useMemo, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import {
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Play,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import { useI18n } from '@/i18n'
import type { BusinessCase, DataFile, Finding } from '@/domain/types'
import { caseFilePath, uploadRemoteFileObject } from '@/lib/data'
import { useCurrentPerson, useSessionStore, useCaseItems } from '@/stores/session-store'
import { accessOnCase } from '@/domain/policy'
import { personById } from '@/domain/sample-data'
import {
  formatDate,
  formatBillions,
  relativeTime,
  changeBetween,
} from '@/domain/money'
import {
  findingsForTeam,
  totalIdentified,
} from '@/domain/findings'
import {
  cleanRows,
  parseUploadedFile,
  type ParseError,
  type ParseResult,
} from '@/domain/cleaning'
import { connectors, fetchFromConnector, type ConnectorId } from '@/domain/connectors'
import { runScenario } from '@/domain/whatif'
import { SAMPLE_SPREADSHEET_CSV } from '@/domain/sample-data'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import { Amounts, AmountsInline } from '@/components/decision/amounts'
import { BarChart, FigurePair } from '@/components/decision/chart'
import { EmptyState, ErrorState } from '@/components/decision/states'
import { GlossaryHint } from '@/components/decision/hints'
import { StageTrack, PersonChip, SampleFigureNote } from '@/components/decision/badges'

// ---------------------------------------------------------------- Overview

export function OverviewPanel({ businessCase }: { businessCase: BusinessCase }) {
  const { t } = useI18n()
  const owner = personById(businessCase.ownerId)
  const waitingOn = businessCase.waitingOnId ? personById(businessCase.waitingOnId) : undefined
  const findings = useCaseItems((s) => s.findings, businessCase.id)
  const actions = useCaseItems((s) => s.actions, businessCase.id)

  const nextStep = (() => {
    if (findings.length > 0 && actions.length === 0)
      return t('findings.empty.body')
    if (actions.some((a) => a.status === 'proposed'))
      return t('actions.empty.body')
    if (actions.some((a) => a.status === 'approved'))
      return t('actions.markReceived')
    return businessCase.waitingOnReason ?? t('common.next')
  })()

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{t('cases.detail.summary')}</CardTitle>
          <CardDescription>{businessCase.summary}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <StageTrack stage={businessCase.stage} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('cases.detail.owner')}
              </p>
              {owner ? (
                <PersonChip name={owner.name} initials={owner.initials} role={owner.role} className="mt-1" />
              ) : null}
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('workspace.whoWaitingOnWhom')}
              </p>
              <p className="mt-1 text-sm">
                {waitingOn ? (
                  <>
                    {waitingOn.name} — {businessCase.waitingOnReason}
                  </>
                ) : (
                  <span className="text-muted-foreground">{t('home.waitingOnMe.empty')}</span>
                )}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('cases.detail.sector')}
              </p>
              <p className="mt-1 text-sm">{t(`sector.${businessCase.sector}`)}</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('cases.detail.created')}
              </p>
              <p className="mt-1 text-sm">
                {formatDate(businessCase.createdAt)} ·{' '}
                {relativeTime(businessCase.lastActivityAt)}
              </p>
            </div>
          </div>

          <Separator />

          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t('workspace.nextStep')}
            </p>
            <p className="mt-1 flex items-start gap-2 text-sm">
              <ArrowRight className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              {nextStep}
            </p>
          </div>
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

      {businessCase.publicFigures?.length ? (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>{t('welcome.samples')}</CardTitle>
              <Badge variant="outline" className="border-dashed border-warning/60 text-warning">
                <FlaskConical className="me-1 size-3" aria-hidden="true" />
                {t('common.sample')}
              </Badge>
            </div>
            <CardDescription>{t('money.billions', { currency: 'NGN' })}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <SampleFigureNote />
            <div className="grid gap-3 sm:grid-cols-2">
              {businessCase.publicFigures.map((f) => (
                <FigurePair
                  key={f.id}
                  label={f.label}
                  earlier={f.earlier}
                  later={f.later}
                  asOfEarlier={f.asOfEarlier}
                  asOfLater={f.asOfLater}
                  note={f.note}
                />
              ))}
            </div>
            <p className="text-sm text-muted-foreground">
              {businessCase.summary.includes('cannot conclude')
                ? ''
                : 'Arrows mean earlier to later values, not money recovered.'}
            </p>
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}

// -------------------------------------------------------------------- Data

export function DataPanel({ businessCase }: { businessCase: BusinessCase }) {
  const { t } = useI18n()
  const sampleMode = useSessionStore((s) => s.sampleMode)
  const viewingAsId = useSessionStore((s) => s.viewingAsId)
  const currentPersonId = useSessionStore((s) => s.currentPersonId)
  const currentPerson = useCurrentPerson()
  const personId = sampleMode ? viewingAsId : currentPersonId
  const access = personId ? accessOnCase(personId, businessCase.members) : 'none'
  // Bringing records in is an editing job. People who can only look at a case
  // (executives, department users) never see the upload controls.
  const canEdit = access === 'edit' || currentPerson?.role === 'admin'
  const files = useCaseItems((s) => s.dataFiles, businessCase.id)
  const rows = useCaseItems((s) => s.dataRows, businessCase.id)
  const allChanges = useSessionStore(useShallow((s) => s.cleaningChanges))
  const changes = useMemo(
    () => allChanges.filter((c) => files.some((f) => f.id === c.fileId)),
    [allChanges, files]
  )
  const addFile = useSessionStore((s) => s.addFile)
  const runChecks = useSessionStore((s) => s.runChecks)
  const undo = useSessionStore((s) => s.undoCleaningChange)
  const person = useSessionStore((s) => s.viewingAsId ?? s.currentPersonId)

  const downloadFile = useSessionStore((s) => s.downloadFile)
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [source, setSource] = useState<ConnectorId>('file')
  const [url, setUrl] = useState('')
  const [paste, setPaste] = useState('')

  /**
   * Hands the person the file they originally uploaded.
   *
   * The link is short-lived and only works for someone the case already lets
   * in, so the browser asks for one when it is needed rather than keeping one.
   */
  const download = async (f: DataFile) => {
    setError(null)
    const result = await downloadFile(f.id)
    if (!result.ok || !result.url) {
      setError(result.error ?? t('common.error'))
      return
    }
    const link = document.createElement('a')
    link.href = result.url
    link.download = f.name
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    link.remove()
  }

  /** A readable name for something that arrived from a link. */
  const nameFromUrl = (address: string): string => {
    try {
      const parsed = new URL(address)
      const last = parsed.pathname.split('/').filter(Boolean).pop()
      return last ?? parsed.hostname
    } catch {
      return t('data.source.sheetName')
    }
  }

  /**
   * Turns a parse failure into a sentence.
   *
   * Connectors fail in ways a file upload cannot - a link that blocks other
   * sites, a sheet that was never published - and saying which is which is the
   * difference between a person retrying and a person giving up.
   */
  const parseErrorMessage = (error: ParseError): string => {
    switch (error) {
      case 'too-large':
        return t('data.error.tooLarge')
      case 'bad-type':
        return t('data.error.badType')
      case 'empty':
        return t('data.error.empty')
      case 'blocked':
        return t('data.error.blocked')
      case 'bad-url':
        return t('data.error.badUrl')
      case 'network':
        return t('data.error.network')
      default:
        return t('data.error.parse')
    }
  }

  /**
   * Saves rows that have already been read, wherever they came from.
   *
   * The source only decides how the rows were read. Once they are read, a
   * pasted table and an uploaded spreadsheet are the same thing, and go through
   * the same cleaning, the same storage and the same record.
   */
  const saveParsed = async (
    parsed: ParseResult,
    meta: { name: string; sizeBytes: number; original?: File }
  ) => {
    const fileId = `file-${Date.now()}`
    const cleaned = cleanRows(parsed, {
      caseId: businessCase.id,
      fileId,
      appliedBy: person ?? 'someone',
      appliedAt: new Date().toISOString(),
    })

    // Keep the original before recording the rows. If the bytes cannot be
    // stored, nothing is saved: a file record pointing at bytes that were never
    // written would be worse than no record at all. A pasted table has no
    // original to keep, which is fine - the rows are the record.
    let storagePath: string | null = null
    if (!sampleMode && meta.original) {
      const objectId = crypto.randomUUID()
      const stored = await uploadRemoteFileObject(businessCase.id, objectId, meta.original)
      if (!stored.ok) {
        setError(stored.error ?? t('common.error'))
        return
      }
      storagePath = caseFilePath(businessCase.id, objectId)
    }

    const result = await addFile(businessCase.id, {
      fileId,
      name: meta.name,
      kind: parsed.kind,
      sizeBytes: meta.sizeBytes,
      rowCount: parsed.rows.length,
      rows: cleaned.rows,
      rawRows: parsed.rows,
      changes: cleaned.changes,
      health: cleaned.health,
      storagePath,
    })
    if (!result.ok) setError(result.error ?? t('common.error'))
  }

  const ingest = async (file: File) => {
    setError(null)
    setBusy(true)
    try {
      const parsed = await parseUploadedFile(file)
      if (!parsed.ok) {
        setError(parseErrorMessage(parsed.error))
        return
      }
      await saveParsed(parsed, { name: file.name, sizeBytes: file.size, original: file })
    } catch {
      setError(t('data.error.parse'))
    } finally {
      setBusy(false)
    }
  }

  /** Reads from whichever source the person chose. */
  const connect = async (source: ConnectorId) => {
    setError(null)
    setBusy(true)
    try {
      const parsed = await fetchFromConnector(source, { url, text: paste })
      if (!parsed.ok) {
        setError(parseErrorMessage(parsed.error))
        return
      }
      const name =
        source === 'sheets'
          ? t('data.source.sheetName')
          : source === 'paste'
            ? t('data.source.pasteName')
            : nameFromUrl(url)
      await saveParsed(parsed, { name, sizeBytes: 0 })
    } catch {
      setError(t('data.error.parse'))
    } finally {
      setBusy(false)
    }
  }

  /** Load the bundled sample spreadsheet, so the checks can be seen working. */
  const loadSample = () => {
    const file = new File([SAMPLE_SPREADSHEET_CSV], 'sample-work-done-not-billed.csv', {
      type: 'text/csv',
    })
    void ingest(file)
  }

  const latestHealth = files[0]?.health

  return (
    <div className="space-y-6">
      {canEdit ? (
      <Card>
        <CardHeader>
          <CardTitle>{t('data.upload')}</CardTitle>
          <CardDescription>{t('data.upload.help')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>{t('data.source.where')}</Label>
            <div className="flex flex-wrap gap-2">
              {connectors.map((c) => (
                <Button
                  key={c.id}
                  type="button"
                  variant={source === c.id ? 'secondary' : 'outline'}
                  size="sm"
                  title={c.describes}
                  aria-pressed={source === c.id}
                  onClick={() => {
                    setSource(c.id)
                    setError(null)
                  }}
                >
                  {c.label}
                </Button>
              ))}
            </div>
          </div>

          {source === 'file' ? (
            <>
              <input
                ref={inputRef}
                type="file"
                accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) void ingest(file)
                  e.target.value = ''
                }}
              />
              <div className="flex flex-wrap gap-3">
                <Button onClick={() => inputRef.current?.click()} disabled={busy}>
                  <Upload aria-hidden="true" />
                  {busy ? t('data.uploading') : t('data.upload')}
                </Button>
                <Button variant="outline" onClick={loadSample} disabled={busy}>
                  <FlaskConical aria-hidden="true" />
                  {t('welcome.seeSample')} (CSV)
                </Button>
              </div>
            </>
          ) : source === 'paste' ? (
            <div className="space-y-2">
              <Label htmlFor="paste-source">{t('data.source.pasteLabel')}</Label>
              <Textarea
                id="paste-source"
                rows={4}
                value={paste}
                onChange={(e) => setPaste(e.target.value)}
                placeholder={'customer,amount\nAcme,100'}
              />
              <Button onClick={() => void connect('paste')} disabled={busy || !paste.trim()}>
                {busy ? t('data.uploading') : t('data.source.connect')}
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="url-source">{t('data.source.urlLabel')}</Label>
              <Input
                id="url-source"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/…"
              />
              <p className="text-xs text-muted-foreground">{t('data.source.urlHint')}</p>
              <Button onClick={() => void connect(source)} disabled={busy || !url.trim()}>
                {busy ? t('data.uploading') : t('data.source.connect')}
              </Button>
            </div>
          )}

          {rows.length > 0 ? (
            <Button variant="secondary" onClick={() => runChecks(businessCase.id)}>
              <Play aria-hidden="true" />
              {t('findings.title')}
            </Button>
          ) : null}
          {error ? <ErrorState body={error} onRetry={() => setError(null)} /> : null}
        </CardContent>
      </Card>
      ) : null}

      {files.length === 0 ? (
        <EmptyState
          icon={Database}
          title={t('data.noFiles.title')}
          body={t('data.noFiles.body')}
        />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>{t('data.files')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {files.map((f) => (
                <div key={f.id} className="rounded-lg border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileSpreadsheet className="size-4 text-muted-foreground" aria-hidden="true" />
                    <span className="font-medium">{f.name}</span>
                    <Badge variant="outline">{f.kind.toUpperCase()}</Badge>
                    <Badge variant="secondary">{t('data.originalReadOnly')}</Badge>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="ml-auto"
                      disabled={!f.storagePath}
                      title={f.storagePath ? t('data.downloadOriginal') : t('data.originalNotStored')}
                      onClick={() => void download(f)}
                    >
                      <Download className="size-3.5" aria-hidden="true" />
                      {t('data.download')}
                    </Button>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {f.rowCount.toLocaleString('en-NG')} rows ·{' '}
                    {(f.sizeBytes / 1024).toFixed(0)} KB · {f.uploadedBy} ·{' '}
                    {relativeTime(f.uploadedAt)}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>

          {latestHealth ? (
            <Card>
              <CardHeader>
                <CardTitle>{t('data.health')}</CardTitle>
                <CardDescription>{t('data.health.checkedAt', { when: relativeTime(latestHealth.checkedAt) })}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <div className="flex items-baseline justify-between text-sm">
                    <span>{t('data.health.completeness')}</span>
                    <span className="tabular-nums">
                      {(latestHealth.completeness * 100).toFixed(1)}%
                    </span>
                  </div>
                  <Progress
                    value={Math.round(latestHealth.completeness * 100)}
                    className="mt-1"
                  />
                </div>
                <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    ['data.health.duplicates', latestHealth.duplicates],
                    ['data.health.missingFields', latestHealth.missingFields],
                    ['data.health.dateProblems', latestHealth.dateProblems],
                    ['data.health.mixedCurrencies', latestHealth.mixedCurrencies],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="rounded-lg border p-3">
                      <dt className="text-xs text-muted-foreground">{t(String(label))}</dt>
                      <dd className="mt-1 text-xl font-semibold tabular-nums">
                        {Number(value).toLocaleString('en-NG')}
                      </dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>{t('data.changes')}</CardTitle>
              <CardDescription>{t('data.changes.empty')}</CardDescription>
            </CardHeader>
            <CardContent>
              {changes.length === 0 ? (
                <EmptyState title={t('data.changes.empty')} />
              ) : (
                <div className="table-scroll">
                  <table className="w-full text-sm">
                    <caption className="sr-only">{t('data.changes')}</caption>
                    <thead>
                      <tr className="border-b text-start">
                        <th scope="col" className="py-2 pe-4 text-start font-medium">{t('data.preview')}</th>
                        <th scope="col" className="py-2 pe-4 text-start font-medium">{t('common.edit')}</th>
                        <th scope="col" className="py-2 pe-4 text-start font-medium">Before</th>
                        <th scope="col" className="py-2 pe-4 text-start font-medium">After</th>
                        <th scope="col" className="py-2 text-start font-medium">
                          <span className="sr-only">{t('common.undo')}</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {changes.slice(0, 50).map((c) => (
                        <tr key={c.id} className="border-b last:border-0">
                          <td className="py-2 pe-4">
                            {c.row} · {c.column}
                          </td>
                          <td className="py-2 pe-4">{c.what}</td>
                          <td className="py-2 pe-4 break-anywhere text-muted-foreground">{c.before}</td>
                          <td className="py-2 pe-4 break-anywhere">{c.after}</td>
                          <td className="py-2">
                            {c.undone ? (
                              <Badge variant="secondary">{t('data.undone')}</Badge>
                            ) : (
                              <Button variant="ghost" size="sm" onClick={() => void undo(c.id)}>
                                {t('common.undo')}
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {rows.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>{t('data.preview')}</CardTitle>
                <CardDescription>
                  {t('data.preview.rows', { count: Math.min(8, rows.length), total: rows.length })}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="table-scroll">
                  <table className="w-full text-sm">
                    <caption className="sr-only">{t('data.preview')}</caption>
                    <thead>
                      <tr className="border-b text-start">
                        {Object.keys(rows[0].values).map((h) => (
                          <th key={h} scope="col" className="py-2 pe-4 text-start font-medium">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(0, 8).map((r) => (
                        <tr key={r.id} className="border-b last:border-0">
                          {Object.keys(r.values).map((h) => (
                            <td key={h} className="py-2 pe-4 break-anywhere">
                              {r.values[h]}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Findings

export function FindingsPanel({ businessCase }: { businessCase: BusinessCase }) {
  const { t } = useI18n()
  const allFindings = useCaseItems((s) => s.findings, businessCase.id)
  const rows = useCaseItems((s) => s.dataRows, businessCase.id)
  const setStatus = useSessionStore((s) => s.setFindingStatus)
  const addComment = useSessionStore((s) => s.addComment)
  const personId = useSessionStore((s) => s.viewingAsId ?? s.currentPersonId)
  const person = personId ? personById(personId) : undefined

  // Department users see only their own team's findings.
  const visible =
    person?.role === 'department_user' && person.team
      ? findingsForTeam(allFindings, rows, person.team)
      : allFindings

  if (allFindings.length === 0) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title={t('findings.empty.title')}
        body={t('findings.empty.body')}
      />
    )
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {t('findings.evidence.note')}
      </p>
      <ul className="space-y-4">
        {visible.map((f) => (
          <li key={f.id}>
            <FindingCard
              finding={f}
              onCheck={() => setStatus(f.id, 'checked')}
              onDismiss={() => setStatus(f.id, 'dismissed')}
              onComment={(body) => addComment(businessCase.id, body, f.id)}
            />
          </li>
        ))}
      </ul>
      {visible.length === 0 ? (
        <EmptyState title={t('findings.notForYourTeam')} />
      ) : null}
    </div>
  )
}

function FindingCard({
  finding,
  onCheck,
  onDismiss,
  onComment,
}: {
  finding: Finding
  onCheck: () => void
  onDismiss: () => void
  onComment: (body: string) => void
}) {
  const { t } = useI18n()
  const [comment, setComment] = useState('')
  const [open, setOpen] = useState(false)

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <CardTitle className="text-base leading-snug">
            <GlossaryHint term="Finding">{finding.title}</GlossaryHint>
          </CardTitle>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">{t(`findings.kind.${finding.kind}`)}</Badge>
            <Badge variant="secondary">
              {t('findings.confidence')}: {t(`findings.confidence.${finding.confidence}`)}
            </Badge>
            {finding.status !== 'open' ? (
              <Badge variant="outline">{t(`findings.status.${finding.status}`)}</Badge>
            ) : null}
          </div>
        </div>
        <CardDescription>{finding.explanation}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t('findings.amount')}
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {formatBillions(finding.amount.amount, finding.amount.currency, finding.amount.asOf)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {t('findings.rule')}
            </p>
            <p className="mt-1 text-sm">{finding.rule}</p>
            <p className="mt-1 text-xs text-muted-foreground">{finding.confidenceNote}</p>
          </div>
        </div>

        <div>
          <Button variant="outline" size="sm" onClick={() => setOpen((v) => !v)}>
            {open ? t('common.close') : t('findings.evidence')} ({finding.evidence.length})
          </Button>
          {open ? (
            <div className="table-scroll mt-3">
              <table className="w-full text-sm">
                <caption className="sr-only">{t('findings.evidence')}</caption>
                <thead>
                  <tr className="border-b text-start">
                    <th scope="col" className="py-2 pe-4 text-start font-medium">
                      {t('findings.evidence.row', { row: '', file: '' }).split(' ')[0]}
                    </th>
                    <th scope="col" className="py-2 text-start font-medium">
                      {t('findings.evidence')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {finding.evidence.map((e) => (
                    <tr key={e.id} className="border-b last:border-0">
                      <td className="py-2 pe-4 whitespace-nowrap tabular-nums">
                        {t('findings.evidence.row', { row: e.sourceRow, file: e.fileId })}
                      </td>
                      <td className="py-2 break-anywhere">{e.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={onCheck}>
            <CheckCircle2 aria-hidden="true" />
            {t('findings.check')}
          </Button>
          <Button size="sm" variant="ghost" onClick={onDismiss}>
            {t('findings.dismiss')}
          </Button>
        </div>

        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (comment.trim()) {
              onComment(comment.trim())
              setComment('')
            }
          }}
        >
          <Label htmlFor={`comment-${finding.id}`} className="sr-only">
            {t('activity.title')}
          </Label>
          <Input
            id={`comment-${finding.id}`}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={t('activity.empty.body')}
          />
          <Button type="submit" size="sm" variant="secondary">
            {t('common.save')}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

// ---------------------------------------------------------------- Analysis

export function AnalysisPanel({ businessCase }: { businessCase: BusinessCase }) {
  const { t } = useI18n()
  const findings = useCaseItems((s) => s.findings, businessCase.id)
  const saveScenario = useSessionStore((s) => s.saveScenario)
  const [lateMonths, setLateMonths] = useState(12)
  const [neverPaid, setNeverPaid] = useState(10)
  const [result, setResult] = useState<ReturnType<typeof runScenario> | null>(null)

  const base = totalIdentified(findings)

  const run = () => {
    const r = runScenario(base, {
      caseId: businessCase.id,
      lateMonths,
      neverPaidShare: neverPaid / 100,
      currency: businessCase.currency,
      createdBy: 'you',
      createdAt: new Date().toISOString(),
      id: `sc-${Date.now()}`,
    })
    setResult(r)
    saveScenario(r)
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{t('analysis.trend')}</CardTitle>
          <CardDescription>{t('money.billions', { currency: businessCase.currency })}</CardDescription>
        </CardHeader>
        <CardContent>
          {businessCase.publicFigures?.length ? (
            <div className="space-y-6">
              {businessCase.publicFigures.slice(0, 3).map((f) => {
                const change = changeBetween(f.earlier, f.later)
                return (
                  <BarChart
                    key={f.id}
                    caption={f.label}
                    reading={`${f.label} went ${change.label} from ${f.earlier} to ${f.later} billion.`}
                    unit={`${f.currency} billions`}
                    series={[
                      { key: 'earlier', label: f.asOfEarlier, value: f.earlier, pattern: 'solid' },
                      { key: 'later', label: f.asOfLater, value: f.later, pattern: 'diagonal' },
                    ]}
                  />
                )
              })}
              <SampleFigureNote />
            </div>
          ) : (
            <EmptyState title={t('analysis.noData')} />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('analysis.whatIf')}</CardTitle>
          <CardDescription>{t('analysis.whatIf.note')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="late-months">{t('analysis.lateMonths', { months: lateMonths })}</Label>
              <Input
                id="late-months"
                type="range"
                min={0}
                max={36}
                value={lateMonths}
                onChange={(e) => setLateMonths(Number(e.target.value))}
                className="h-11"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="never-paid">{t('analysis.neverPaidShare', { share: neverPaid })}</Label>
              <Input
                id="never-paid"
                type="range"
                min={0}
                max={50}
                value={neverPaid}
                onChange={(e) => setNeverPaid(Number(e.target.value))}
                className="h-11"
              />
            </div>
          </div>

          <p className="text-sm text-muted-foreground">
            {t('findings.amount')}:{' '}
            <strong className="font-semibold text-foreground tabular-nums">
              {formatBillions(base, businessCase.currency)}
            </strong>{' '}
            ({t('money.identified')})
          </p>

          <Button onClick={run} disabled={base === 0}>
            <Play aria-hidden="true" />
            {t('analysis.run')}
          </Button>

          {result ? (
            <div className="rounded-lg border bg-muted/40 p-4" aria-live="polite">
              <Badge variant="outline" className="border-dashed">
                <FlaskConical className="me-1 size-3" aria-hidden="true" />
                {t('analysis.whatIf')}
              </Badge>
              <p className="mt-2 text-sm">{result.reading}</p>
              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted-foreground">{t('analysis.result')}</dt>
                  <dd className="tabular-nums font-semibold">
                    {formatBillions(result.scenario.result, result.scenario.currency)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">
                    {t('analysis.range', { low: '', high: '' }).split(' to ')[0]}
                  </dt>
                  <dd className="tabular-nums">
                    {formatBillions(result.scenario.rangeLow, result.scenario.currency)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">High</dt>
                  <dd className="tabular-nums">
                    {formatBillions(result.scenario.rangeHigh, result.scenario.currency)}
                  </dd>
                </div>
              </dl>
              <p className="mt-3 text-xs text-muted-foreground">{t('analysis.scenarioSaved')}</p>
            </div>
          ) : null}

          {base === 0 ? (
            <p className="text-sm text-muted-foreground">{t('findings.empty.body')}</p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}

export { AmountsInline }
