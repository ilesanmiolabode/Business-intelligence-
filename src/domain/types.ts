/**
 * Decision Layer — domain types.
 *
 * These mirror the database tables in `supabase/migrations`. Keep the two in
 * step: the browser enforces the same rules for a fast, clear interface, and
 * the database enforces them again so the screen can never be bypassed.
 */

// ---------------------------------------------------------------- enums

export type AppRole = 'admin' | 'analyst' | 'executive' | 'department_user'

export const APP_ROLES: AppRole[] = [
  'admin',
  'analyst',
  'executive',
  'department_user',
]

/** Access a person has to one case. A person can hold a different level on each case. */
export type AccessLevel = 'none' | 'view' | 'comment' | 'edit' | 'approve'

export const ACCESS_LEVELS: AccessLevel[] = [
  'none',
  'view',
  'comment',
  'edit',
  'approve',
]

/** Ordered, so the app can show progress along the workflow. */
export type CaseStage =
  | 'draft'
  | 'data_ready'
  | 'findings'
  | 'action_proposed'
  | 'approval'
  | 'in_progress'
  | 'money_received'
  | 'closed'

export const CASE_STAGES: CaseStage[] = [
  'draft',
  'data_ready',
  'findings',
  'action_proposed',
  'approval',
  'in_progress',
  'money_received',
  'closed',
]

/**
 * These values mirror the database's `action_status` enum exactly. They used to
 * disagree: the app said `completed` where the database says `closed`, so a
 * real action could never be read back faithfully. The database is the source
 * of truth for a status, so the app now matches it.
 */
export type ActionStatus =
  | 'proposed'
  | 'approved'
  | 'rejected'
  | 'in_progress'
  | 'received'
  | 'closed'

export const ACTION_STATUSES: ActionStatus[] = [
  'proposed',
  'approved',
  'rejected',
  'in_progress',
  'received',
  'closed',
]

export type Sector =
  | 'technology_services'
  | 'vehicles_and_equipment'
  | 'power'
  | 'telecoms'
  | 'banking_and_insurance'
  | 'oil_and_gas'
  | 'healthcare'
  | 'logistics'
  | 'retail'
  | 'construction'
  | 'government'

export const SECTORS: Sector[] = [
  'technology_services',
  'vehicles_and_equipment',
  'power',
  'telecoms',
  'banking_and_insurance',
  'oil_and_gas',
  'healthcare',
  'logistics',
  'retail',
  'construction',
  'government',
]

// ---------------------------------------------------------------- money

/**
 * Three amounts, kept apart everywhere.
 *   identified — work suggests this money may be missing
 *   approved   — a person with the right to approve has signed it off
 *   received   — money actually landed, with evidence, marked by the right person
 * Only `received` is ever counted as a result.
 */
export interface MoneyTriple {
  identified: number
  approved: number
  received: number
}

export type MoneyAmount = keyof MoneyTriple

export const MONEY_AMOUNTS: MoneyAmount[] = ['identified', 'approved', 'received']

/** Money is always stored with its currency and the date it was valued. */
export interface Money {
  amount: number
  currency: string
  /** ISO date (YYYY-MM-DD) the amount was measured on. */
  asOf: string
}

export function moneyTriple(
  identified = 0,
  approved = 0,
  received = 0
): MoneyTriple {
  return { identified, approved, received }
}

// ---------------------------------------------------------------- people

export interface Person {
  id: string
  name: string
  email: string
  role: AppRole
  /** Business unit (team) for department users, e.g. billing, credit control. */
  team?: string
  /** Initials for the avatar, so we never need a stock photo. */
  initials: string
  title: string
  /** Sample-mode only: marks demo personas. */
  isSample?: boolean
}

export interface Company {
  id: string
  name: string
  sector: Sector
  country: string
  currency: string
  /** Demo companies are labelled "Sample" everywhere they appear. */
  isSample: boolean
}

export interface BusinessUnit {
  id: string
  companyId: string
  name: string
}

// ---------------------------------------------------------------- cases

export interface CaseMember {
  personId: string
  access: AccessLevel
  /** Business unit this membership covers, for department users. */
  team?: string
}

export interface CaseStageChange {
  id: string
  caseId: string
  from: CaseStage | null
  to: CaseStage
  changedBy: string
  changedAt: string
  note?: string
}

export interface BusinessCase {
  id: string
  companyId: string
  name: string
  /** One plain sentence: what piece of work this case is about. */
  summary: string
  sector: Sector
  stage: CaseStage
  ownerId: string
  /** Person whose turn it is to act, shown as "waiting on you". */
  waitingOnId?: string
  waitingOnReason?: string
  amounts: MoneyTriple
  members: CaseMember[]
  currency: string
  createdAt: string
  lastActivityAt: string
  isSample: boolean
  /** Public-report figures for sample cases. Not verified findings. */
  publicFigures?: PublicFigure[]
}

/** A figure quoted from a public report, with the label it must always carry. */
export interface PublicFigure {
  id: string
  label: string
  /** Earlier and later values, in the company's reporting currency, billions. */
  earlier: number
  later: number
  currency: string
  unit: 'billions' | 'percent' | 'count'
  asOfEarlier: string
  asOfLater: string
  note?: string
}

// ---------------------------------------------------------------- data

export interface DataFile {
  id: string
  caseId: string
  name: string
  kind: 'csv' | 'excel'
  sizeBytes: number
  rowCount: number
  uploadedBy: string
  uploadedAt: string
  /** Originals are kept read-only. */
  readOnly: true
  /**
   * Where the original file is kept, so it can be downloaded again later.
   *
   * Null when the file was added before originals were stored, or when the
   * original could not be kept. The rows that were read out of it are still
   * there either way.
   */
  storagePath: string | null
  health: DataHealth
}

export interface DataHealth {
  rows: number
  columns: number
  completeness: number // 0..1 share of cells that are not blank
  duplicates: number
  missingFields: number
  dateProblems: number
  mixedCurrencies: number
  checkedAt: string
}

/** One reversible cleaning change, shown as a plain "what I changed" list. */
export interface CleaningChange {
  id: string
  fileId: string
  column: string
  row: number
  what: string
  before: string
  after: string
  appliedBy: string
  appliedAt: string
  undone: boolean
}

/** A row of staged case data, kept with its source so figures trace back. */
export interface DataRow {
  id: string
  caseId: string
  fileId: string
  /** Row number in the original file, so evidence can point at it. */
  sourceRow: number
  values: Record<string, string>
}

// ---------------------------------------------------------------- findings

export type FindingKind =
  | 'unbilled_work'
  | 'price_below_contract'
  | 'discount_without_approval'
  | 'overdue_invoice'
  | 'contract_term_not_applied'

export const FINDING_KINDS: FindingKind[] = [
  'unbilled_work',
  'price_below_contract',
  'discount_without_approval',
  'overdue_invoice',
  'contract_term_not_applied',
]

export type Confidence = 'low' | 'medium' | 'high'

export interface FindingEvidence {
  id: string
  rowId: string
  fileId: string
  sourceRow: number
  /** Plain description of what this row shows. */
  note: string
}

export interface Finding {
  id: string
  caseId: string
  kind: FindingKind
  /** Plain words, one or two short sentences. */
  title: string
  explanation: string
  /** The rule that produced it, named in plain words. */
  rule: string
  confidence: Confidence
  /** Why we are that sure, in plain words. */
  confidenceNote: string
  amount: Money
  evidence: FindingEvidence[]
  detectedAt: string
  detectedBy: string
  status: 'open' | 'checked' | 'dismissed'
}

// ---------------------------------------------------------------- analysis

export interface Scenario {
  id: string
  caseId: string
  name: string
  /** Assumption inputs. */
  lateMonths: number
  neverPaidShare: number // 0..1
  /** Outputs, always labelled as a scenario. */
  result: number
  rangeLow: number
  rangeHigh: number
  currency: string
  createdBy: string
  createdAt: string
}

// ---------------------------------------------------------------- actions

export interface ProposedAction {
  id: string
  caseId: string
  findingId?: string
  title: string
  /** What we would do, in plain words. */
  detail: string
  amount: Money
  status: ActionStatus
  proposedBy: string
  proposedAt: string
  /** Who must approve. Never the proposer. */
  approverId?: string
  approvedBy?: string
  approvedAt?: string
  rejectionReason?: string
  /** Who must mark the money received. Never the approver. */
  receiverId?: string
}

export interface Receipt {
  id: string
  caseId: string
  actionId: string
  amount: Money
  /** Evidence that the money landed. */
  evidence: string
  receivedBy: string
  receivedAt: string
}

// ---------------------------------------------------------------- ledger

/**
 * Append-only decision record. Each entry carries a SHA-256 hash of the
 * previous entry, so editing or removing an entry breaks the chain and the
 * break is detectable.
 */
export interface LedgerEntry {
  id: string
  caseId: string
  sequence: number
  /** What was decided, in plain words. */
  decision: string
  decidedBy: string
  decidedAt: string
  /** The evidence this decision relied on. */
  evidence: string
  /** The three amounts at the moment of the decision. */
  amounts: MoneyTriple
  outcome: string
  prevHash: string
  hash: string
}

// ---------------------------------------------------------------- activity

export interface ActivityEntry {
  id: string
  caseId: string
  actorId: string
  actorName: string
  what: string
  detail?: string
  at: string
}

export interface Comment {
  id: string
  caseId: string
  findingId?: string
  authorId: string
  authorName: string
  body: string
  mentions: string[]
  at: string
}

export interface AuditEvent {
  id: string
  companyId: string
  actorId: string
  actorName: string
  /** What happened, e.g. "signed in", "uploaded a file", "approved an action". */
  what: string
  /** Where it came from, e.g. "web · Lagos, NG". */
  from: string
  at: string
  prevHash: string
  hash: string
}

export interface DeviceSession {
  id: string
  personId: string
  device: string
  browser: string
  location: string
  signedInAt: string
  lastSeenAt: string
  current: boolean
}

export interface Invitation {
  id: string
  companyId: string
  email: string
  role: AppRole
  token: string
  createdAt: string
  /** Invitations expire 7 days after they are created. */
  expiresAt: string
  /** An invitation works once, then it is spent. */
  used: boolean
  invitedBy: string
}

export interface Notification {
  id: string
  personId: string
  caseId?: string
  kind: 'approval_waiting' | 'deadline_close' | 'new_finding' | 'handoff'
  title: string
  body: string
  at: string
  read: boolean
  channel: 'in_app' | 'email'
}

export interface AlertSettings {
  personId: string
  approvalWaiting: boolean
  deadlineClose: boolean
  newFinding: boolean
  quietHoursStart: string // "21:00"
  quietHoursEnd: string // "07:00"
  emailEnabled: boolean
}

// ---------------------------------------------------------------- ask

/** A saved plain-English question and its code-run answer. */
export interface SavedAsk {
  id: string
  caseId: string
  personId: string
  question: string
  /** Rows the answer was computed from, so the source is always shown. */
  sourceRows: number[]
  answer: string
  at: string
}
