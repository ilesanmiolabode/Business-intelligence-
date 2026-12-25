import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  CheckCircle2,
  Download,
  FileText,
  Fingerprint,
  Printer,
  ShieldAlert,
  UserPlus,
  XCircle,
} from 'lucide-react'
import { useI18n } from '@/i18n'
import type { BusinessCase, LedgerEntry, ProposedAction } from '@/domain/types'
import { useSessionStore, useCaseItems } from '@/stores/session-store'
import { personById, SAMPLE_PEOPLE } from '@/domain/sample-data'
import { ACCESS_META, mayApprove, mayMarkReceived, teamsFor } from '@/domain/policy'
import { formatBillions, formatDate, formatDateTime, relativeTime } from '@/domain/money'
import { verifyLedger, shortHash } from '@/domain/ledger'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Separator } from '@/components/ui/separator'
import { AmountsInline, AmountsTable } from '@/components/decision/amounts'
import { EmptyState, ErrorState } from '@/components/decision/states'
import { PersonChip, StageBadge } from '@/components/decision/badges'
import { ExportWatermark } from '@/components/decision/hints'

// ----------------------------------------------------------------- Actions

export function ActionsPanel({ businessCase }: { businessCase: BusinessCase }) {
  const { t } = useI18n()
  const actions = useCaseItems((s) => s.actions, businessCase.id)
  const findings = useCaseItems((s) => s.findings, businessCase.id)
  const proposeAction = useSessionStore((s) => s.proposeAction)
  const approveAction = useSessionStore((s) => s.approveAction)
  const rejectAction = useSessionStore((s) => s.rejectAction)
  const markReceived = useSessionStore((s) => s.markReceived)
  const personId = useSessionStore((s) => s.viewingAsId ?? s.currentPersonId)
  const person = personId ? personById(personId) : undefined

  const [formError, setFormError] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [detail, setDetail] = useState('')
  const [amount, setAmount] = useState('')
  const [findingId, setFindingId] = useState('')
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [receiving, setReceiving] = useState<string | null>(null)
  const [receivedAmount, setReceivedAmount] = useState('')
  const [evidence, setEvidence] = useState('')

  if (!person) return null

  const onPropose = async () => {
    if (!title.trim()) {
      setFormError(t('actions.empty.body'))
      return
    }
    const value = Number(amount.replace(/[^0-9.]/g, '')) || 0
    const result = await proposeAction({
      caseId: businessCase.id,
      findingId: findingId || undefined,
      title: title.trim(),
      detail: detail.trim(),
      amount: value,
      currency: businessCase.currency,
    })
    if (!result.ok) {
      setFormError(result.error ?? t('state.error.body'))
      return
    }
    setFormError(null)
    setTitle('')
    setDetail('')
    setAmount('')
    setFindingId('')
  }

  return (
    <div className="space-y-6">
      <Alert>
        <ShieldAlert className="size-4" aria-hidden="true" />
        <AlertTitle>{t('money.onlyReceivedCounts')}</AlertTitle>
        <AlertDescription>
          {t('actions.error.cannotApproveOwn')} {t('actions.error.cannotReceiveAsApprover')}
        </AlertDescription>
      </Alert>

      {actions.length === 0 ? (
        <EmptyState title={t('actions.empty.title')} body={t('actions.empty.body')} />
      ) : (
        <ul className="space-y-4">
          {actions.map((a) => (
            <ActionCard
              key={a.id}
              action={a}
              businessCase={businessCase}
              canApprove={mayApprove(a, person, businessCase.members)}
              canReceive={mayMarkReceived(a, person, businessCase.members)}
              onApprove={() => void approveAction(a.id)}
              onReject={() => setRejecting(rejecting === a.id ? null : a.id)}
              rejecting={rejecting === a.id}
              reason={reason}
              setReason={setReason}
              onConfirmReject={() => {
                void rejectAction(a.id, reason).then((r) => {
                  if (!r.ok) setFormError(r.error ?? null)
                  else {
                    setRejecting(null)
                    setReason('')
                  }
                })
              }}
              onReceive={() => setReceiving(receiving === a.id ? null : a.id)}
              receiving={receiving === a.id}
              receivedAmount={receivedAmount}
              setReceivedAmount={setReceivedAmount}
              evidence={evidence}
              setEvidence={setEvidence}
              onConfirmReceive={() => {
                void markReceived(
                  a.id,
                  Number(receivedAmount.replace(/[^0-9.]/g, '')) || 0,
                  evidence
                ).then((r) => {
                  if (!r.ok) setFormError(r.error ?? null)
                  else {
                    setReceiving(null)
                    setEvidence('')
                    setReceivedAmount('')
                  }
                })
              }}
            />
          ))}
        </ul>
      )}

      {formError ? <ErrorState body={formError} onRetry={() => setFormError(null)} /> : null}

      <Card>
        <CardHeader>
          <CardTitle>{t('actions.propose')}</CardTitle>
          <CardDescription>{t('actions.empty.body')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="action-title">{t('actions.newTitle')}</Label>
            <Input
              id="action-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('actions.newTitle')}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="action-detail">{t('actions.newDetail')}</Label>
            <Textarea
              id="action-detail"
              rows={3}
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              placeholder={t('actions.newDetail')}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="action-amount">{t('findings.amount')}</Label>
              <Input
                id="action-amount"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
              />
            </div>
            {findings.length > 0 ? (
              <div className="space-y-2">
                <Label htmlFor="action-finding">{t('findings.title')}</Label>
                <select
                  id="action-finding"
                  value={findingId}
                  onChange={(e) => setFindingId(e.target.value)}
                  className="flex h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
                >
                  <option value="">{t('common.all')}</option>
                  {findings.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.title}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
          <Button onClick={() => void onPropose()}>{t('actions.propose')}</Button>
        </CardContent>
      </Card>
    </div>
  )
}

function ActionCard({
  action,
  businessCase,
  canApprove,
  canReceive,
  onApprove,
  onReject,
  rejecting,
  reason,
  setReason,
  onConfirmReject,
  onReceive,
  receiving,
  receivedAmount,
  setReceivedAmount,
  evidence,
  setEvidence,
  onConfirmReceive,
}: {
  action: ProposedAction
  businessCase: BusinessCase
  canApprove: boolean
  canReceive: boolean
  onApprove: () => void
  onReject: () => void
  rejecting: boolean
  reason: string
  setReason: (v: string) => void
  onConfirmReject: () => void
  onReceive: () => void
  receiving: boolean
  receivedAmount: string
  setReceivedAmount: (v: string) => void
  evidence: string
  setEvidence: (v: string) => void
  onConfirmReceive: () => void
}) {
  const { t } = useI18n()
  const proposer = personById(action.proposedBy)
  const approver = action.approverId ? personById(action.approverId) : undefined
  const approvedBy = action.approvedBy ? personById(action.approvedBy) : undefined

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <CardTitle className="text-base leading-snug">{action.title}</CardTitle>
          <Badge variant={action.status === 'rejected' ? 'destructive' : 'secondary'}>
            {t(`actions.status.${action.status}`)}
          </Badge>
        </div>
        {action.detail ? <CardDescription>{action.detail}</CardDescription> : null}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs text-muted-foreground">{t('findings.amount')}</p>
            <p className="tabular-nums font-semibold">
              {formatBillions(action.amount.amount, action.amount.currency, action.amount.asOf)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t('cases.detail.owner')}</p>
            {proposer ? (
              <PersonChip name={proposer.name} initials={proposer.initials} className="mt-1" />
            ) : null}
          </div>
        </div>

        {approver ? (
          <p className="text-sm text-muted-foreground">
            {t('actions.approver', { who: approver.name })}
          </p>
        ) : null}
        {approvedBy ? (
          <p className="text-sm text-muted-foreground">
            {t('actions.approvedBy', {
              who: approvedBy.name,
              when: action.approvedAt ? formatDate(action.approvedAt) : '',
            })}
          </p>
        ) : null}
        {action.rejectionReason ? (
          <p className="text-sm text-destructive">
            {t('actions.reject')}: {action.rejectionReason}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {canApprove ? (
            <>
              <Button size="sm" onClick={onApprove}>
                <CheckCircle2 aria-hidden="true" />
                {t('actions.approve')}
              </Button>
              <Button size="sm" variant="outline" onClick={onReject}>
                <XCircle aria-hidden="true" />
                {t('actions.reject')}
              </Button>
            </>
          ) : null}
          {canReceive ? (
            <Button size="sm" variant="secondary" onClick={onReceive}>
              {t('actions.markReceived')}
            </Button>
          ) : null}
        </div>

        {rejecting ? (
          <div className="space-y-2 rounded-lg border p-3">
            <Label htmlFor={`reason-${action.id}`}>{t('actions.rejectReason')}</Label>
            <Textarea
              id={`reason-${action.id}`}
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">{t('actions.rejectReason.help')}</p>
            <Button size="sm" variant="destructive" onClick={onConfirmReject}>
              {t('actions.reject')}
            </Button>
          </div>
        ) : null}

        {receiving ? (
          <div className="space-y-2 rounded-lg border p-3">
            <div className="space-y-2">
              <Label htmlFor={`amount-${action.id}`}>{t('actions.receivedAmount')}</Label>
              <Input
                id={`amount-${action.id}`}
                inputMode="decimal"
                value={receivedAmount}
                onChange={(e) => setReceivedAmount(e.target.value)}
                placeholder={String(action.amount.amount)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`evidence-${action.id}`}>{t('actions.evidence')}</Label>
              <Textarea
                id={`evidence-${action.id}`}
                rows={2}
                value={evidence}
                onChange={(e) => setEvidence(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">{t('actions.evidence.help')}</p>
            </div>
            <Button size="sm" onClick={onConfirmReceive}>
              {t('actions.markReceived')}
            </Button>
          </div>
        ) : null}

        <p className="text-xs text-muted-foreground">
          {t('actions.proposedBy', { who: proposer?.name ?? '' })} ·{' '}
          {relativeTime(action.proposedAt)} · {t(`sector.${businessCase.sector}`)}
        </p>
      </CardContent>
    </Card>
  )
}

// ------------------------------------------------------------------ Ledger

export function LedgerPanel({ businessCase }: { businessCase: BusinessCase }) {
  const { t } = useI18n()
  const ledger = useCaseItems((s) => s.ledger, businessCase.id)
  const realPerson = useSessionStore((s) => s.realPerson)
  const sampleMode = useSessionStore((s) => s.sampleMode)
  const verifyRemoteLedger = useSessionStore((s) => s.verifyRemoteLedger)
  const [check, setCheck] = useState<{ ok: boolean; message: string } | null>(null)
  const [busy, setBusy] = useState(false)

  /** A real ledger was written by the database, so the database checks it. */
  const remoteMode = Boolean(realPerson) && !sampleMode

  const onVerify = async () => {
    setBusy(true)
    // The browser cannot reproduce the hashes the database writes: it hashes
    // its own canonical JSON, where the database hashes Postgres's rendering
    // of the payload. Checking a real ledger here would report a break that
    // is not there, so the database answers instead.
    const result = remoteMode
      ? await verifyRemoteLedger(businessCase.id)
      : await verifyLedger(ledger)
    setCheck(
      result
        ? { ok: result.ok, message: result.message }
        : { ok: false, message: t('ledger.checkFailed') }
    )
    setBusy(false)
  }

  if (ledger.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title={t('ledger.empty.title')}
        body={t('ledger.empty.body')}
      />
    )
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t('ledger.intro')}</p>

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={() => void onVerify()} disabled={busy}>
          <Fingerprint aria-hidden="true" />
          {t('ledger.verify')}
        </Button>
        {check ? (
          <p
            role="status"
            className={check.ok ? 'text-sm text-success' : 'text-sm text-destructive'}
          >
            {check.message}
          </p>
        ) : null}
        <Badge variant="outline" className="ms-auto">
          {t('ledger.appendOnly')}
        </Badge>
      </div>

      <ol className="space-y-3">
        {ledger.map((entry) => (
          <LedgerRow key={entry.id} entry={entry} />
        ))}
      </ol>
    </div>
  )
}

function LedgerRow({ entry }: { entry: LedgerEntry }) {
  const { t } = useI18n()
  const person = personById(entry.decidedBy)
  return (
    <li>
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <CardTitle className="text-base">
              {t('ledger.entry', { n: entry.sequence })}: {entry.decision}
            </CardTitle>
            <span className="text-xs text-muted-foreground">
              {formatDateTime(entry.decidedAt)}
            </span>
          </div>
          <CardDescription>{t('ledger.by', { who: person?.name ?? entry.decidedBy })}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <AmountsInline triple={entry.amounts} />
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('ledger.evidence')}
              </p>
              <p className="mt-1 break-anywhere">{entry.evidence}</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('ledger.outcome')}
              </p>
              <p className="mt-1">{entry.outcome}</p>
            </div>
          </div>
          <Separator />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Fingerprint className="size-3" aria-hidden="true" />
              {t('ledger.hash')}: <code className="break-anywhere">{shortHash(entry.hash, 12)}</code>
            </span>
            <span>
              {t('ledger.linkedTo')}: <code className="break-anywhere">{shortHash(entry.prevHash, 12)}</code>
            </span>
          </div>
        </CardContent>
      </Card>
    </li>
  )
}

// -------------------------------------------------------------------- Team

export function TeamPanel({ businessCase }: { businessCase: BusinessCase }) {
  const { t } = useI18n()
  const members = businessCase.members.filter((m) => m.access !== 'none')
  const handOff = useSessionStore((s) => s.handOffCase)
  const [to, setTo] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{t('team.title')}</CardTitle>
          <CardDescription>{t('team.intro')}</CardDescription>
        </CardHeader>
        <CardContent>
          {members.length === 0 ? (
            <EmptyState title={t('team.empty')} />
          ) : (
            <div className="table-scroll">
              <table className="w-full text-sm">
                <caption className="sr-only">{t('team.title')}</caption>
                <thead>
                  <tr className="border-b text-start">
                    <th scope="col" className="py-2 pe-4 text-start font-medium">{t('team.person')}</th>
                    <th scope="col" className="py-2 pe-4 text-start font-medium">{t('team.role')}</th>
                    <th scope="col" className="py-2 pe-4 text-start font-medium">{t('team.team')}</th>
                    <th scope="col" className="py-2 text-start font-medium">{t('team.access')}</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => {
                    const p = personById(m.personId)
                    if (!p) return null
                    return (
                      <tr key={m.personId} className="border-b last:border-0">
                        <td className="py-2 pe-4">
                          <PersonChip name={p.name} initials={p.initials} />
                        </td>
                        <td className="py-2 pe-4">{t(`role.${p.role}`)}</td>
                        <td className="py-2 pe-4">{m.team ?? p.team ?? '—'}</td>
                        <td className="py-2">
                          <Badge variant="outline">{t(`access.${m.access}`)}</Badge>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {ACCESS_META[m.access].summary}
                          </p>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('actions.hand_off_case')}</CardTitle>
          <CardDescription>{t('actions.hand_off_case')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="handoff-to">{t('team.person')}</Label>
              <select
                id="handoff-to"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="flex h-11 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
              >
                <option value="">{t('common.all')}</option>
                {SAMPLE_PEOPLE.filter((p) => p.id !== businessCase.ownerId).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {t(`role.${p.role}`)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="handoff-note">{t('activity.title')}</Label>
              <Input
                id="handoff-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('activity.title')}
              />
            </div>
          </div>
          {error ? <ErrorState body={error} onRetry={() => setError(null)} /> : null}
          <Button
            onClick={() => {
              const result = handOff(businessCase.id, to, note)
              if (!result.ok) setError(result.error ?? null)
              else {
                setTo('')
                setNote('')
                setError(null)
              }
            }}
            disabled={!to}
          >
            <UserPlus aria-hidden="true" />
            {t('actions.hand_off_case')}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------- Activity

export function ActivityPanel({ businessCase }: { businessCase: BusinessCase }) {
  const { t } = useI18n()
  const entries = useCaseItems((s) => s.activity, businessCase.id)
  const comments = useCaseItems((s) => s.comments, businessCase.id)

  const timeline = [
    ...entries.map((e) => ({ kind: 'activity' as const, at: e.at, e })),
    ...comments.map((c) => ({ kind: 'comment' as const, at: c.at, e: c })),
  ].sort((a, b) => b.at.localeCompare(a.at))

  if (timeline.length === 0) {
    return <EmptyState title={t('activity.empty.title')} body={t('activity.empty.body')} />
  }

  return (
    <ol className="space-y-3">
      {timeline.map((item) => (
        <li key={item.e.id} className="flex gap-3">
          <span
            className="mt-1.5 size-2 shrink-0 rounded-full bg-primary"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1 rounded-lg border bg-card p-3">
            <p className="text-sm">
              <strong className="font-semibold">
                {'actorName' in item.e ? item.e.actorName : ''}
              </strong>{' '}
              {item.kind === 'comment'
                ? `commented: ${'body' in item.e ? item.e.body : ''}`
                : item.e.what}
            </p>
            {item.kind === 'activity' && item.e.detail ? (
              <p className="mt-1 text-sm text-muted-foreground">{item.e.detail}</p>
            ) : null}
            <p className="mt-1 text-xs text-muted-foreground">
              {formatDateTime(item.at)} · {relativeTime(item.at)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  )
}

// ------------------------------------------------------------------ Report

export function ReportPanel({ businessCase }: { businessCase: BusinessCase }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const findings = useCaseItems((s) => s.findings, businessCase.id)
  const ledger = useCaseItems((s) => s.ledger, businessCase.id)
  const personId = useSessionStore((s) => s.viewingAsId ?? s.currentPersonId)
  const logExport = useSessionStore((s) => s.logExport)
  const person = personId ? personById(personId) : undefined
  const exportedAt = new Date().toISOString()

  const csv = () => {
    const rows = [
      ['Field', 'Value'],
      ['Case', businessCase.name],
      ['Sector', t(`sector.${businessCase.sector}`)],
      ['Stage', t(`stage.${businessCase.stage}`)],
      ['Identified', String(businessCase.amounts.identified)],
      ['Approved', String(businessCase.amounts.approved)],
      ['Received', String(businessCase.amounts.received)],
      ['Findings', String(findings.length)],
      ['Decisions', String(ledger.length)],
      ['Currency', businessCase.currency],
      ['Exported by', person?.name ?? ''],
      ['Exported at', exportedAt],
    ]
    return rows
      .map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(','))
      .join('\n')
  }

  const download = () => {
    // Every export is logged: who took data out, which case, and when.
    logExport(businessCase.id, 'csv')
    const blob = new Blob([csv()], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `decision-layer-${businessCase.id}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={() => {
            logExport(businessCase.id, 'print')
            window.print()
          }}
        >
          <Printer aria-hidden="true" />
          {t('report.print')}
        </Button>
        <Button variant="outline" onClick={download}>
          <Download aria-hidden="true" />
          {t('report.exportCsv')}
        </Button>
      </div>

      <Card className="print:border-0">
        <CardHeader>
          <CardTitle>{businessCase.name}</CardTitle>
          <CardDescription>
            {t(`sector.${businessCase.sector}`)} · {t('cases.detail.stage')}:{' '}
            {t(`stage.${businessCase.stage}`)}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <section>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {t('report.summary')}
            </h3>
            <p className="mt-1 text-sm">{businessCase.summary}</p>
          </section>

          <section>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {t('report.amounts')}
            </h3>
            <div className="mt-2">
              <AmountsTable triple={businessCase.amounts} currency={businessCase.currency} />
            </div>
          </section>

          <section>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {t('report.evidence')}
            </h3>
            {findings.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">{t('findings.empty.body')}</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {findings.map((f) => (
                  <li key={f.id} className="text-sm">
                    <strong className="font-medium">{f.title}</strong> —{' '}
                    {formatBillions(f.amount.amount, f.amount.currency, f.amount.asOf)} ·{' '}
                    {t(`findings.confidence.${f.confidence}`)} ·{' '}
                    {f.evidence.length} evidence rows
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {t('report.decisions')}
            </h3>
            {ledger.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">{t('ledger.empty.body')}</p>
            ) : (
              <ol className="mt-2 space-y-1 text-sm">
                {ledger.map((e) => (
                  <li key={e.id}>
                    {e.sequence}. {e.decision} — {personById(e.decidedBy)?.name} ·{' '}
                    {formatDate(e.decidedAt)}
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {t('report.nextSteps')}
            </h3>
            <p className="mt-1 text-sm">
              {businessCase.waitingOnReason ?? t('home.waitingOnMe.empty')}
            </p>
          </section>

          <ExportWatermark who={person?.name ?? 'unknown'} when={formatDateTime(exportedAt)} />
        </CardContent>
        <CardFooter className="no-print">
          <Button variant="ghost" size="sm" onClick={() => navigate({ to: '/cases', search: { stage: undefined, q: undefined } })}>
            {t('workspace.backToCases')}
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}

export { StageBadge, teamsFor }
