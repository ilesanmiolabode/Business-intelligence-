import type {
  Confidence,
  DataRow,
  Finding,
  FindingEvidence,
  FindingKind,
} from './types'

/**
 * Findings engine.
 *
 * Every check here is a rule run by code over the case's own rows. No language
 * model guesses a number, and no figure is estimated. Each finding points back
 * to the exact rows it was worked out from, so a person can check it.
 *
 * The same rules are described in `supabase/migrations/0003_findings.sql` as
 * SQL views, so the database can run them too.
 */

export interface ParsedRow {
  /** 1-based row number in the original file, so evidence can cite it. */
  sourceRow: number
  customer: string
  contractId: string
  workDate: string
  service: string
  deliveredValue: number
  invoicedAmount: number
  invoiceDate: string
  dueDate: string
  paid: boolean
  discountPct: number
  discountApproved: boolean
  agreedMinimum: number
  monthlyFeeCharged: number
  currency: string
  team: string
  /** Raw values, kept so the evidence can show exactly what was read. */
  raw: Record<string, string>
}

export const NUMERIC_FIELDS = [
  'delivered_value',
  'invoiced_amount',
  'discount_pct',
  'agreed_minimum',
  'monthly_fee_charged',
] as const

/** Parse a number that may carry commas, spaces or a currency symbol. */
export function parseNumber(value: string | undefined): number {
  if (value === undefined || value === null) return 0
  const cleaned = String(value).replace(/[^0-9.\-]/g, '')
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return 0
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : 0
}

export function parseDate(value: string | undefined): Date | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  const d = new Date(trimmed)
  return Number.isNaN(d.getTime()) ? null : d
}

export function isTruthy(value: string | undefined): boolean {
  if (!value) return false
  const v = value.trim().toLowerCase()
  return ['yes', 'y', 'true', '1', 'paid', 'approved'].includes(v)
}

/** Turn staged data rows into typed rows the rules can read. */
export function toParsedRows(rows: DataRow[]): ParsedRow[] {
  return rows.map((r) => {
    const v = r.values
    return {
      sourceRow: r.sourceRow,
      customer: v.customer ?? '',
      contractId: v.contract_id ?? '',
      workDate: v.work_date ?? '',
      service: v.service ?? '',
      deliveredValue: parseNumber(v.delivered_value),
      invoicedAmount: parseNumber(v.invoiced_amount),
      invoiceDate: v.invoice_date ?? '',
      dueDate: v.due_date ?? '',
      paid: isTruthy(v.paid),
      discountPct: parseNumber(v.discount_pct),
      discountApproved: isTruthy(v.discount_approved),
      agreedMinimum: parseNumber(v.agreed_minimum),
      monthlyFeeCharged: parseNumber(v.monthly_fee_charged),
      currency: (v.currency ?? 'NGN').trim().toUpperCase(),
      team: v.team ?? '',
      raw: v,
    }
  })
}

/** Plain description of a row, used as evidence. */
export function evidenceNote(row: ParsedRow): string {
  const parts = [row.customer || 'Unknown customer']
  if (row.service) parts.push(row.service)
  if (row.deliveredValue > 0)
    parts.push(`delivered ${row.deliveredValue.toLocaleString('en-NG')}`)
  if (row.invoicedAmount > 0)
    parts.push(`invoiced ${row.invoicedAmount.toLocaleString('en-NG')}`)
  return parts.join(' · ')
}

export interface RuleContext {
  caseId: string
  fileId: string
  /** "Today" for overdue checks. Injectable so tests are stable. */
  today?: Date
  detectedBy: string
  detectedAt: string
  /** Currency for amounts, taken from the rows when not given. */
  currency?: string
}

function evidenceFor(row: ParsedRow, fileId: string): FindingEvidence {
  return {
    id: `ev-${fileId}-${row.sourceRow}`,
    rowId: `${fileId}-${row.sourceRow}`,
    fileId,
    sourceRow: row.sourceRow,
    note: evidenceNote(row),
  }
}

/** Plain words for how sure a finding is. Shared with the data layer so a
 * finding read back from the database reads exactly like one found here. */
export const CONFIDENCE_NOTE: Record<Confidence, string> = {
  high: 'The row states it plainly, with no reading between the lines.',
  medium: 'The row states the facts, but one field needed interpreting.',
  low: 'The row is incomplete, so a person should check the original record.',
}

/**
 * Run all five checks over the rows.
 *
 * Each rule is a pure function of the rows, so the same input always gives the
 * same findings. Amounts are summed with code.
 */
export function runFindings(rows: ParsedRow[], ctx: RuleContext): Finding[] {
  const today = ctx.today ?? new Date()
  const currency = ctx.currency ?? rows[0]?.currency ?? 'NGN'
  const findings: Finding[] = []

  const push = (
    kind: FindingKind,
    title: string,
    explanation: string,
    rule: string,
    confidence: Confidence,
    amount: number,
    evidence: FindingEvidence[]
  ) => {
    if (evidence.length === 0) return
    findings.push({
      id: `f-${kind}-${ctx.caseId}-${findings.length + 1}`,
      caseId: ctx.caseId,
      kind,
      title,
      explanation,
      rule,
      confidence,
      confidenceNote: CONFIDENCE_NOTE[confidence],
      amount: {
        amount: Math.round(amount * 100) / 100,
        currency,
        asOf: ctx.detectedAt.slice(0, 10),
      },
      evidence,
      detectedAt: ctx.detectedAt,
      detectedBy: ctx.detectedBy,
      status: 'open',
    })
  }

  // 1. Work done but not yet billed: work delivered, nothing invoiced.
  {
    const hits = rows.filter((r) => r.deliveredValue > 0 && r.invoicedAmount === 0)
    push(
      'unbilled_work',
      'Work delivered with no invoice behind it',
      `${hits.length} ${hits.length === 1 ? 'row shows' : 'rows show'} work delivered but nothing invoiced. Check the delivery records before proposing any action.`,
      'Work delivered and no invoice amount on the same row.',
      hits.every((r) => r.customer && r.workDate) ? 'high' : 'medium',
      hits.reduce((sum, r) => sum + r.deliveredValue, 0),
      hits.map((r) => evidenceFor(r, ctx.fileId))
    )
  }

  // 2. Price below the agreed price: invoiced less than the work delivered.
  {
    const hits = rows.filter(
      (r) => r.invoicedAmount > 0 && r.deliveredValue > r.invoicedAmount
    )
    push(
      'price_below_contract',
      'Invoiced less than the work delivered',
      `${hits.length} ${hits.length === 1 ? 'row shows' : 'rows show'} an invoice smaller than the value of the work on the same row.`,
      'Invoice amount is less than the delivered value on the same row.',
      'high',
      hits.reduce((sum, r) => sum + (r.deliveredValue - r.invoicedAmount), 0),
      hits.map((r) => evidenceFor(r, ctx.fileId))
    )
  }

  // 3. Discount without approval.
  {
    const hits = rows.filter((r) => r.discountPct > 0 && !r.discountApproved)
    push(
      'discount_without_approval',
      'A discount with no sign-off on the row',
      `${hits.length} ${hits.length === 1 ? 'row has' : 'rows have'} a discount marked as not approved. Someone with the right to approve needs to look at each one.`,
      'A discount above zero with the approval field not set to yes.',
      'high',
      hits.reduce((sum, r) => sum + (r.deliveredValue * r.discountPct) / 100, 0),
      hits.map((r) => evidenceFor(r, ctx.fileId))
    )
  }

  // 4. Overdue invoices: invoiced, past the due date, not paid.
  {
    const hits = rows.filter((r) => {
      if (r.paid) return false
      if (r.invoicedAmount <= 0) return false
      const due = parseDate(r.dueDate)
      return !!due && due.getTime() < today.getTime()
    })
    push(
      'overdue_invoice',
      'Invoices past the date they were due',
      `${hits.length} ${hits.length === 1 ? 'invoice is' : 'invoices are'} past the due date and not marked paid.`,
      'Invoice amount above zero, due date before today, and not marked paid.',
      'high',
      hits.reduce((sum, r) => sum + r.invoicedAmount, 0),
      hits.map((r) => evidenceFor(r, ctx.fileId))
    )
  }

  // 5. Agreed term not applied: a minimum agreed but a smaller fee charged.
  {
    const hits = rows.filter(
      (r) => r.agreedMinimum > 0 && r.monthlyFeeCharged < r.agreedMinimum
    )
    push(
      'contract_term_not_applied',
      'An agreed minimum not charged',
      `${hits.length} ${hits.length === 1 ? 'row shows' : 'rows show'} a fee below the minimum agreed in the contract.`,
      'Agreed minimum above zero and the fee charged is below it.',
      'high',
      hits.reduce((sum, r) => sum + (r.agreedMinimum - r.monthlyFeeCharged), 0),
      hits.map((r) => evidenceFor(r, ctx.fileId))
    )
  }

  return findings
}

/** Total identified across findings. Calculated, never estimated. */
export function totalIdentified(findings: Finding[]): number {
  return findings.reduce((sum, f) => sum + f.amount.amount, 0)
}

/** Findings for one team, so department users see only their own work. */
export function findingsForTeam(
  findings: Finding[],
  rows: DataRow[],
  team: string
): Finding[] {
  const wanted = team.trim().toLowerCase()
  const teamRows = new Set(
    rows
      .filter((r) => (r.values.team ?? '').trim().toLowerCase() === wanted)
      .map((r) => r.sourceRow)
  )
  return findings.filter((f) => f.evidence.some((e) => teamRows.has(e.sourceRow)))
}

export const RULE_DESCRIPTIONS: Record<FindingKind, string> = {
  unbilled_work: 'Work delivered and no invoice amount on the same row.',
  price_below_contract: 'Invoice amount is less than the delivered value on the same row.',
  discount_without_approval: 'A discount above zero with the approval field not set to yes.',
  overdue_invoice: 'Invoice amount above zero, due date before today, and not marked paid.',
  contract_term_not_applied: 'Agreed minimum above zero and the fee charged is below it.',
}
