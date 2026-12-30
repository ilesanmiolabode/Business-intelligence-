import type {
  AccessLevel,
  AppRole,
  BusinessCase,
  CaseMember,
  CaseStage,
  CleaningChange,
  Comment,
  Confidence,
  DataFile,
  DataHealth,
  DataRow,
  Finding,
  FindingEvidence,
  FindingKind,
  LedgerEntry,
  Money,
  Person,
  ProposedAction,
  Receipt,
  Sector,
} from '@/domain/types'
import { CONFIDENCE_NOTE, RULE_DESCRIPTIONS } from '@/domain/findings'
import { personById } from '@/domain/sample-data'
import { supabase } from './supabase'

/**
 * The data-access layer.
 *
 * These functions read and write the real tables in Supabase. Row level
 * security scopes every query to the signed-in person's company and cases, so
 * the browser never has to filter by company itself. The sample store in the
 * browser is the fallback when real auth is off.
 *
 * Slice 1 covers the case list: listing the cases a person can see and opening
 * a new one. Amounts are computed in a later slice; here they start at zero so
 * the list is correct and honest rather than guessed.
 */

interface CaseRow {
  id: string
  company_id: string
  name: string
  summary: string
  sector: string
  currency: string
  stage: string
  owner_id: string
  is_sample: boolean
  created_at: string
  updated_at: string
}

interface MemberRow {
  case_id: string
  user_id: string
  access: string
}

function mapMember(row: MemberRow): CaseMember {
  return { personId: row.user_id, access: row.access as AccessLevel }
}

type Amounts = { identified: number; approved: number; received: number }

// Action statuses that mean the money has been approved (and possibly beyond).
// These match the database's action_status enum exactly.
const APPROVED_STATUSES = ['approved', 'in_progress', 'received', 'closed']

/**
 * The three amounts, calculated from the real tables, never estimated.
 *   identified — findings that are not dismissed
 *   approved   — actions that have been approved
 *   received   — receipts, mapped to their case through the action
 */
async function amountsByCase(caseIds: string[]): Promise<Map<string, Amounts>> {
  const map = new Map<string, Amounts>()
  if (!supabase || caseIds.length === 0) return map
  const ensure = (id: string): Amounts => {
    const a = map.get(id) ?? { identified: 0, approved: 0, received: 0 }
    map.set(id, a)
    return a
  }

  const { data: findings } = await supabase
    .from('findings')
    .select('case_id, amount, status')
    .in('case_id', caseIds)
  for (const f of (findings ?? []) as { case_id: string; amount: number; status: string }[]) {
    if (f.status !== 'dismissed') ensure(f.case_id).identified += Number(f.amount)
  }

  const { data: actions } = await supabase
    .from('actions')
    .select('id, case_id, amount, status')
    .in('case_id', caseIds)
  const actionToCase = new Map<string, string>()
  for (const a of (actions ?? []) as { id: string; case_id: string; amount: number; status: string }[]) {
    actionToCase.set(a.id, a.case_id)
    if (APPROVED_STATUSES.includes(a.status)) ensure(a.case_id).approved += Number(a.amount)
  }

  const { data: receipts } = await supabase.from('receipts').select('action_id, amount')
  for (const r of (receipts ?? []) as { action_id: string; amount: number }[]) {
    const caseId = actionToCase.get(r.action_id)
    if (caseId) ensure(caseId).received += Number(r.amount)
  }

  return map
}

function mapCase(row: CaseRow, members: CaseMember[], amounts: Amounts): BusinessCase {
  return {
    id: row.id,
    companyId: row.company_id,
    name: row.name,
    summary: row.summary,
    sector: row.sector as Sector,
    stage: row.stage as CaseStage,
    ownerId: row.owner_id,
    amounts,
    members,
    currency: row.currency,
    createdAt: row.created_at,
    lastActivityAt: row.updated_at,
    isSample: row.is_sample,
  }
}

/** The cases this person can see, with their per-case access and three amounts. */
export async function listMyCases(): Promise<BusinessCase[]> {
  if (!supabase) return []
  const { data: cases, error } = await supabase
    .from('cases')
    .select('*')
    .order('updated_at', { ascending: false })
  if (error || !cases) return []

  const rows = cases as CaseRow[]
  const caseIds = rows.map((c) => c.id)
  const [members, amounts] = await Promise.all([
    supabase.from('case_members').select('case_id, user_id, access'),
    amountsByCase(caseIds),
  ])

  const byCase = new Map<string, CaseMember[]>()
  for (const m of (members.data ?? []) as MemberRow[]) {
    const list = byCase.get(m.case_id) ?? []
    list.push(mapMember(m))
    byCase.set(m.case_id, list)
  }
  return rows.map((c) =>
    mapCase(c, byCase.get(c.id) ?? [], amounts.get(c.id) ?? { identified: 0, approved: 0, received: 0 })
  )
}

/** Opens a new case for the signed-in person, who becomes its owner and approver. */
export async function createCase(input: {
  name: string
  summary: string
  sector: Sector
  currency: string
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'No database is connected.' }
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'You must be signed in to open a case.' }

  const { data: profile } = await supabase
    .from('profiles')
    .select('company_id')
    .eq('id', user.id)
    .maybeSingle()
  if (!profile) return { ok: false, error: 'Your company could not be found.' }

  const { data: created, error } = await supabase
    .from('cases')
    .insert({
      company_id: profile.company_id,
      name: input.name,
      summary: input.summary,
      sector: input.sector,
      currency: input.currency,
      owner_id: user.id,
      stage: 'draft',
    })
    .select('id')
    .single()
  if (error || !created) return { ok: false, error: 'The case could not be opened.' }

  // The owner is a member with the right to approve their own case's work.
  await supabase.from('case_members').insert({
    company_id: profile.company_id,
    case_id: created.id,
    user_id: user.id,
    access: 'approve',
  })
  return { ok: true }
}

// ---------------------------------------------------------------- slice 3
//
// One case's workspace: the tables that hang off a single case, read so the
// workspace tabs show the company's own data rather than the bundled samples.
// Row level security still scopes every query; nothing here filters by company.
//
// Two collections are deliberately left out, because reading them would show
// something that is not true:
//
//   ledger    The database hashes `prev_hash || E'\n' || payload::text`, where
//             `payload::text` is Postgres's own rendering of the jsonb. The
//             browser hashes its own canonical JSON, so it cannot reproduce
//             those hashes. Loading remote entries would make the Verify
//             button report a broken chain that is not broken — a false alarm
//             about tampering. Verification belongs in the database.
//
//   activity  There is no case-activity table. `audit_events` records company
//             and invitation events only, so reading it here would present
//             unrelated company history as case activity.

interface ProfileRow {
  id: string
  full_name: string
  email: string
}

interface RoleRow {
  user_id: string
  role: string
}

interface FindingRow {
  id: string
  title: string
  rule_id: string
  explanation: string
  amount: number
  currency: string
  confidence: string
  status: string
  created_at: string
}

interface EvidenceRow {
  id: string
  finding_id: string
  file_id: string | null
  row_number: number | null
  note: string
}

interface ActionRow {
  id: string
  case_id: string
  finding_id: string | null
  title: string
  detail: string
  amount: number
  currency: string
  status: string
  proposed_by: string
  approved_by: string | null
  received_by: string | null
  created_at: string
}

interface ApprovalRow {
  action_id: string
  decision: string
  reason: string
  created_at: string
}

interface ReceiptRow {
  id: string
  action_id: string
  received_by: string
  amount: number
  currency: string
  evidence: string
  received_at: string
}

interface FileRow {
  id: string
  name: string
  kind: string
  size_bytes: number
  row_count: number
  health: string
  uploaded_by: string | null
  uploaded_at: string
  /** Where the original file is kept, or null if it was not. */
  storage_path: string | null
}

interface RowRow {
  id: string
  file_id: string
  row_number: number
  values_parsed: Record<string, string> | null
}

interface ChangeRow {
  id: string
  file_id: string
  kind: string
  detail: string
  undone: boolean
  made_by: string | null
  created_at: string
}

interface CommentRow {
  id: string
  author_id: string | null
  body: string
  created_at: string
}

const ROLE_TITLES: Record<AppRole, string> = {
  admin: 'Company Admin',
  analyst: 'Analyst',
  executive: 'Executive',
  department_user: 'Department user',
}

function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || '?'
  )
}

/**
 * The signed-in person's colleagues, so a real case shows names instead of
 * blank chips. Roles come from `user_roles`, never from the profile.
 */
export async function loadCompanyPeople(): Promise<Person[]> {
  if (!supabase) return []
  const [{ data: profiles }, { data: roles }] = await Promise.all([
    supabase.from('profiles').select('id, full_name, email'),
    supabase.from('user_roles').select('user_id, role'),
  ])
  const roleByUser = new Map<string, AppRole>()
  for (const r of (roles ?? []) as RoleRow[]) roleByUser.set(r.user_id, r.role as AppRole)
  return ((profiles ?? []) as ProfileRow[]).map((p) => {
    const role = roleByUser.get(p.id) ?? 'department_user'
    return {
      id: p.id,
      name: p.full_name,
      email: p.email,
      role,
      initials: initialsOf(p.full_name),
      title: ROLE_TITLES[role],
    }
  })
}

/**
 * The database tracks that a person has acted on a finding (`action_proposed`)
 * or that it is finished (`closed`). The interface has one word for "a person
 * has looked at this": checked. Both map to it; neither is treated as dismissed,
 * so both still count as money identified.
 */
const FINDING_STATUS: Record<string, Finding['status']> = {
  open: 'open',
  dismissed: 'dismissed',
  action_proposed: 'checked',
  closed: 'checked',
}

const FINDING_KINDS_SET = new Set<string>([
  'unbilled_work',
  'price_below_contract',
  'discount_without_approval',
  'overdue_invoice',
  'contract_term_not_applied',
])

/** The rule that produced a finding is stored as its id; the plain name comes
 * from the shared rule list, so the two never drift apart. */
function kindOf(ruleId: string): FindingKind {
  return (FINDING_KINDS_SET.has(ruleId) ? ruleId : 'unbilled_work') as FindingKind
}

function confidenceOf(value: string): Confidence {
  return value === 'high' || value === 'low' ? value : 'medium'
}

function dateOf(timestamp: string): string {
  return timestamp.slice(0, 10)
}

export interface CaseWorkspace {
  findings: Finding[]
  actions: ProposedAction[]
  receipts: Receipt[]
  files: DataFile[]
  rows: DataRow[]
  changes: CleaningChange[]
  comments: Comment[]
}

/**
 * Everything the workspace tabs need for one case, read from the real tables.
 * Returns null when the case is not visible to the signed-in person.
 */
export async function loadCaseWorkspace(caseId: string): Promise<CaseWorkspace | null> {
  if (!supabase) return null

  const { data: caseRow } = await supabase
    .from('cases')
    .select('id, currency')
    .eq('id', caseId)
    .maybeSingle()
  if (!caseRow) return null
  const currency = (caseRow.currency as string) ?? 'NGN'

  const [{ data: findingRows }, { data: actionRows }, { data: fileRows }, { data: changeRows }, { data: commentRows }] =
    await Promise.all([
      supabase
        .from('findings')
        .select('id, title, rule_id, explanation, amount, currency, confidence, status, created_at')
        .eq('case_id', caseId)
        .order('created_at', { ascending: false }),
      supabase
        .from('actions')
        .select(
          'id, case_id, finding_id, title, detail, amount, currency, status, proposed_by, approved_by, received_by, created_at'
        )
        .eq('case_id', caseId)
        .order('created_at', { ascending: false }),
      supabase
        .from('data_files')
        .select('id, name, kind, size_bytes, row_count, health, uploaded_by, uploaded_at, storage_path')
        .eq('case_id', caseId)
        .order('uploaded_at', { ascending: false }),
      supabase
        .from('data_cleaning_log')
        .select('id, file_id, kind, detail, undone, made_by, created_at')
        .eq('case_id', caseId)
        .order('created_at', { ascending: false }),
      supabase
        .from('comments')
        .select('id, author_id, body, created_at')
        .eq('case_id', caseId)
        .order('created_at', { ascending: false }),
    ])

  const findingsRaw = (findingRows ?? []) as FindingRow[]
  const actionsRaw = (actionRows ?? []) as ActionRow[]
  const filesRaw = (fileRows ?? []) as FileRow[]
  const changesRaw = (changeRows ?? []) as ChangeRow[]
  const commentsRaw = (commentRows ?? []) as CommentRow[]

  const findingIds = findingsRaw.map((f) => f.id)
  const actionIds = actionsRaw.map((a) => a.id)

  const [{ data: evidenceRows }, { data: receiptRows }, { data: approvalRows }, { data: rowRows }] = await Promise.all([
    findingIds.length
      ? supabase
          .from('finding_evidence')
          .select('id, finding_id, file_id, row_number, note')
          .in('finding_id', findingIds)
      : Promise.resolve({ data: [] as EvidenceRow[] }),
    actionIds.length
      ? supabase
          .from('receipts')
          .select('id, action_id, received_by, amount, currency, evidence, received_at')
          .in('action_id', actionIds)
      : Promise.resolve({ data: [] as ReceiptRow[] }),
    actionIds.length
      ? supabase.from('approvals').select('action_id, decision, reason, created_at').in('action_id', actionIds)
      : Promise.resolve({ data: [] as ApprovalRow[] }),
    supabase
      .from('data_rows')
      .select('id, file_id, row_number, values_parsed')
      .eq('case_id', caseId)
      .order('row_number', { ascending: true }),
  ])

  const evidenceRaw = (evidenceRows ?? []) as EvidenceRow[]
  const receiptsRaw = (receiptRows ?? []) as ReceiptRow[]
  const approvalsRaw = (approvalRows ?? []) as ApprovalRow[]
  const rowsRaw = (rowRows ?? []) as RowRow[]

  const evidenceByFinding = new Map<string, FindingEvidence[]>()
  for (const e of evidenceRaw) {
    const list = evidenceByFinding.get(e.finding_id) ?? []
    list.push({
      id: e.id,
      rowId: e.file_id ? `${e.file_id}:${e.row_number ?? 0}` : e.id,
      fileId: e.file_id ?? '',
      sourceRow: e.row_number ?? 0,
      note: e.note,
    })
    evidenceByFinding.set(e.finding_id, list)
  }

  const findings: Finding[] = findingsRaw.map((f) => {
    const kind = kindOf(f.rule_id)
    const confidence = confidenceOf(f.confidence)
    return {
      id: f.id,
      caseId,
      kind,
      title: f.title,
      explanation: f.explanation,
      rule: RULE_DESCRIPTIONS[kind],
      confidence,
      confidenceNote: CONFIDENCE_NOTE[confidence],
      amount: { amount: Number(f.amount), currency: f.currency ?? currency, asOf: dateOf(f.created_at) },
      evidence: evidenceByFinding.get(f.id) ?? [],
      detectedAt: f.created_at,
      // The findings table records no author, so there is no name to show.
      detectedBy: '',
      status: FINDING_STATUS[f.status] ?? 'open',
    }
  })

  const approvalsByAction = new Map<string, ApprovalRow[]>()
  for (const a of approvalsRaw) {
    const list = approvalsByAction.get(a.action_id) ?? []
    list.push(a)
    approvalsByAction.set(a.action_id, list)
  }

  const actions: ProposedAction[] = actionsRaw.map((a) => {
    const decisions = approvalsByAction.get(a.id) ?? []
    const approved = decisions.find((d) => d.decision === 'approved')
    const rejected = decisions.find((d) => d.decision === 'rejected')
    const amount: Money = { amount: Number(a.amount), currency: a.currency ?? currency, asOf: dateOf(a.created_at) }
    return {
      id: a.id,
      caseId: a.case_id,
      findingId: a.finding_id ?? undefined,
      title: a.title,
      detail: a.detail,
      amount,
      status: a.status as ProposedAction['status'],
      proposedBy: a.proposed_by,
      proposedAt: a.created_at,
      approvedBy: a.approved_by ?? undefined,
      // The approval row carries the moment of the decision; `updated_at` does
      // not, because any later change moves it too.
      approvedAt: approved?.created_at,
      rejectionReason: rejected?.reason || undefined,
      receiverId: a.received_by ?? undefined,
    }
  })

  const receipts: Receipt[] = receiptsRaw.map((r) => {
    const action = actionsRaw.find((a) => a.id === r.action_id)
    return {
      id: r.id,
      caseId: action?.case_id ?? caseId,
      actionId: r.action_id,
      amount: { amount: Number(r.amount), currency: r.currency ?? currency, asOf: dateOf(r.received_at) },
      evidence: r.evidence,
      receivedBy: r.received_by,
      receivedAt: r.received_at,
    }
  })

  const rows: DataRow[] = rowsRaw.map((r) => ({
    id: r.id,
    caseId,
    fileId: r.file_id,
    sourceRow: r.row_number,
    values: r.values_parsed ?? {},
  }))

  const changes: CleaningChange[] = changesRaw.map((c) => ({
    id: c.id,
    fileId: c.file_id,
    // The log records what was done and to which file, not which cell.
    column: '',
    row: 0,
    what: c.detail || c.kind,
    before: '',
    after: '',
    appliedBy: c.made_by ?? '',
    appliedAt: c.created_at,
    undone: c.undone,
  }))

  const files: DataFile[] = filesRaw.map((f) => ({
    id: f.id,
    caseId,
    name: f.name,
    kind: f.kind === 'excel' ? 'excel' : 'csv',
    sizeBytes: Number(f.size_bytes),
    rowCount: Number(f.row_count),
    uploadedBy: f.uploaded_by ?? '',
    uploadedAt: f.uploaded_at,
    readOnly: true,
    storagePath: f.storage_path ?? null,
    health: healthFor(f, rows, changes),
  }))

  const comments: Comment[] = commentsRaw.map((c) => ({
    id: c.id,
    caseId,
    authorId: c.author_id ?? '',
    authorName: c.author_id ? personNameOf(c.author_id) : '',
    body: c.body,
    mentions: Array.from(c.body.matchAll(/@(\w+)/g)).map((m) => m[1]),
    at: c.created_at,
  }))

  return { findings, actions, receipts, files, rows, changes, comments }
}

/** Resolves a name from the people already loaded. Falls back to a neutral
 * label rather than inventing a name. */
function personNameOf(personId: string): string {
  const person = personById(personId)
  return person?.name ?? 'A colleague'
}

// ---------------------------------------------------------------- slice 5
//
// Writing actions, approvals and receipts. The database enforces the rules:
// who may propose, who may approve, and who may confirm the money arrived. The
// browser shows the same refusals for a fast answer, but the database is the
// one that decides.

/**
 * Turns a refusal from the database into a plain sentence.
 *
 * The database already writes these in plain words, so they are passed through
 * when recognised. Anything unrecognised falls back to a neutral message rather
 * than showing a person a database error.
 */
function actionErrorMessage(message: string | undefined): string {
  const m = (message ?? '').toLowerCase()
  if (m.includes('cannot approve work you proposed'))
    return 'You cannot approve work you proposed yourself. Ask someone else.'
  if (m.includes('cannot confirm receipt'))
    return 'You approved this money, so someone else must confirm it arrived.'
  if (m.includes('only be marked received after approval'))
    return 'Money can only be marked received after it has been approved.'
  if (m.includes('amount received must be greater than zero'))
    return 'Enter the amount that actually arrived. It has to be more than zero.'
  if (m.includes('cannot be more than the amount approved'))
    return 'That is more than was approved. Enter the amount that arrived, up to the approved figure.'
  if (m.includes('finding does not belong to this case'))
    return 'That finding belongs to a different case. Choose one from this case.'
  if (m.includes('permission')) return 'You do not have permission to do that on this case.'
  // The database says "That action was not found." — matching "not been found"
  // would never fire, and a person would get the neutral fallback instead.
  if (m.includes('not found')) return 'That could not be found.'
  if (m.includes('unknown decision')) return 'That decision is not one this case accepts.'
  if (m.includes('give the action a title')) return 'Give the action a title.'
  return 'That change could not be saved. Please try again.'
}

/** Records a proposed action. The proposer is always the signed-in person. */
export async function proposeRemoteAction(input: {
  caseId: string
  findingId?: string
  title: string
  detail: string
  amount: number
  currency: string
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'No database is connected.' }
  const { error } = await supabase.rpc('propose_action', {
    p_case: input.caseId,
    p_title: input.title,
    p_detail: input.detail,
    p_amount: input.amount,
    p_currency: input.currency,
    p_finding: input.findingId ?? null,
  })
  if (error) return { ok: false, error: actionErrorMessage(error.message) }
  return { ok: true }
}

/** Approves or rejects an action. Rejection needs a reason, kept in the ledger. */
export async function decideRemoteAction(
  actionId: string,
  decision: 'approved' | 'rejected',
  reason: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'No database is connected.' }
  const { error } = await supabase.rpc('approve_action', {
    p_action: actionId,
    p_decision: decision,
    p_reason: reason,
  })
  if (error) return { ok: false, error: actionErrorMessage(error.message) }
  return { ok: true }
}

/** Confirms money arrived, with evidence. The approver may not confirm it. */
export async function markRemoteReceived(
  actionId: string,
  amount: number,
  evidence: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'No database is connected.' }
  const { error } = await supabase.rpc('mark_received', {
    p_action: actionId,
    p_amount: amount,
    p_evidence: evidence,
  })
  if (error) return { ok: false, error: actionErrorMessage(error.message) }
  return { ok: true }
}

/** Moves a case to a new stage and records who moved it and why. */
export async function setRemoteCaseStage(
  caseId: string,
  stage: CaseStage,
  reason: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'No database is connected.' }
  const { error } = await supabase.rpc('set_case_stage', {
    p_case: caseId,
    p_stage: stage,
    p_reason: reason,
  })
  if (error) return { ok: false, error: actionErrorMessage(error.message) }
  return { ok: true }
}

// ---------------------------------------------------------------- slice 6
//
// Uploading and cleaning. The database already held these tables and the case
// workspace already read them; nothing wrote to them, so an uploaded file was
// lost on refresh.

/** Turns a refusal from the database into a plain sentence. */
function fileErrorMessage(message: string | undefined): string {
  const m = (message ?? '').toLowerCase()
  if (m.includes('permission')) return 'You do not have permission to add files to this case.'
  if (m.includes('not found')) return 'That could not be found.'
  if (m.includes('file type')) return 'That file type is not supported.'
  if (m.includes('give the file a name')) return 'Give the file a name.'
  if (m.includes('could not be read')) return 'That file could not be read.'
  if (m.includes('does not belong to this case')) return 'That file does not belong to this case.'
  return 'That file could not be saved. Please try again.'
}

// ---------------------------------------------------------------- the original
//
// The rows read out of a spreadsheet are not the spreadsheet. Keeping the
// original means a person can download the file they were actually sent, months
// later, after refreshing the page and signing back in.

const CASE_FILES_BUCKET = 'case-files'

/** Turns a storage refusal into a plain sentence. */
function storageErrorMessage(message: string | undefined): string {
  const m = (message ?? '').toLowerCase()
  if (m.includes('row-level security') || m.includes('policy') || m.includes('unauthorized'))
    return 'You do not have permission to add files to this case.'
  if (m.includes('exceeded') || m.includes('size limit') || m.includes('too large'))
    return 'That file is too large to store.'
  if (m.includes('already exists')) return 'That file is already stored.'
  if (m.includes('not found')) return 'That file is no longer available.'
  return 'That file could not be stored. Please try again.'
}

/**
 * Where a file lives: the case first, then a name that cannot clash.
 *
 * The first folder is what decides who may read it, so the case has to come
 * first. The name is a fresh id rather than the file's own name, so two people
 * can upload a file called "work done.xlsx" without one overwriting the other.
 */
export function caseFilePath(caseId: string, objectId: string): string {
  return `${caseId}/${objectId}`
}

/**
 * Stores the original bytes of an uploaded file.
 *
 * This happens before the rows are saved, so if the file cannot be stored
 * nothing is saved at all: a file record that points at bytes that were never
 * written would be worse than no record.
 */
export async function uploadRemoteFileObject(
  caseId: string,
  objectId: string,
  file: File
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'No database is connected.' }
  const { error } = await supabase.storage.from(CASE_FILES_BUCKET).upload(
    caseFilePath(caseId, objectId),
    file,
    {
      contentType: file.type || 'application/octet-stream',
      // A fresh name every time, so a retry cannot silently overwrite.
      upsert: false,
    }
  )
  if (error) return { ok: false, error: storageErrorMessage(error.message) }
  return { ok: true }
}

/**
 * A short-lived link to download one original file.
 *
 * The bucket is private, so the link only works for five minutes and only for
 * someone the case already lets in. Nothing is published to the internet.
 */
export async function createRemoteFileDownloadUrl(
  storagePath: string
): Promise<{ ok: boolean; url?: string; error?: string }> {
  if (!supabase) return { ok: false, error: 'No database is connected.' }
  const { data, error } = await supabase.storage
    .from(CASE_FILES_BUCKET)
    .createSignedUrl(storagePath, 300)
  if (error || !data?.signedUrl) {
    return { ok: false, error: storageErrorMessage(error?.message) }
  }
  return { ok: true, url: data.signedUrl }
}

/**
 * Saves an uploaded file, its rows and what cleaning did to them, in one call.
 *
 * Each row carries both the values as they arrived and the values after
 * cleaning, so a figure can still be traced back to the spreadsheet. The
 * browser never sends a company id: the database works it out.
 *
 * `storagePath` is where the original bytes were put. It is optional so a file
 * that could not be stored is still recorded, with its rows, rather than lost.
 */
export async function saveRemoteFile(input: {
  caseId: string
  name: string
  kind: 'csv' | 'excel'
  sizeBytes: number
  health: string
  storagePath?: string | null
  rows: Array<{ rowNumber: number; raw: Record<string, string>; values: Record<string, string> }>
  changes: Array<{ kind: string; detail: string }>
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'No database is connected.' }
  const { error } = await supabase.rpc('save_uploaded_file', {
    p_case: input.caseId,
    p_name: input.name,
    p_kind: input.kind,
    p_size_bytes: input.sizeBytes,
    p_health: input.health,
    p_rows: input.rows.map((r) => ({
      row_number: r.rowNumber,
      raw: r.raw,
      values_parsed: r.values,
    })),
    p_changes: input.changes.map((c) => ({ kind: c.kind, detail: c.detail })),
    p_storage_path: input.storagePath ?? null,
  })
  if (error) return { ok: false, error: fileErrorMessage(error.message) }
  return { ok: true }
}

/**
 * Marks a cleaning change as undone.
 *
 * The change is not deleted: the record of what was done, and that it was
 * reversed, stays visible.
 */
export async function undoRemoteCleaningChange(
  changeId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'No database is connected.' }
  const { error } = await supabase.rpc('undo_cleaning_change', { p_change: changeId })
  if (error) return { ok: false, error: fileErrorMessage(error.message) }
  return { ok: true }
}

// ---------------------------------------------------------------- slice 4
//
// The Decision Ledger. The chain is written by database triggers and checked
// by the database, never by the browser: each entry's hash covers the hash of
// the entry before it plus the entry's own payload as Postgres renders it, and
// the browser cannot reproduce that rendering. A browser-side check of a real
// ledger would report a broken chain that is not broken.

/**
 * What a decision records. This is the contract for the `payload` column, and
 * `action` carries `decision` as well so the entry is readable on its own.
 */
export interface LedgerPayload {
  decision: string
  evidence: string
  amounts: { identified: number; approved: number; received: number }
  outcome: string
}

interface LedgerRow {
  id: string
  sequence: number
  action: string
  actor_id: string | null
  payload: Record<string, unknown> | null
  prev_hash: string
  hash: string
  created_at: string
}

/** Reads a number out of a jsonb payload without trusting its shape. */
function numberFrom(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function stringFrom(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

/**
 * A case's Decision Ledger, oldest first.
 *
 * The payload is read defensively: an entry written by an older version, or by
 * hand, still shows what it does say rather than breaking the whole ledger.
 */
export async function loadCaseLedger(caseId: string): Promise<LedgerEntry[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('ledger_entries')
    .select('id, sequence, action, actor_id, payload, prev_hash, hash, created_at')
    .eq('case_id', caseId)
    .order('sequence', { ascending: true })
  if (error || !data) return []

  return (data as LedgerRow[]).map((row) => {
    const payload = (row.payload ?? {}) as Record<string, unknown>
    const rawAmounts = (payload.amounts ?? {}) as Record<string, unknown>
    return {
      id: row.id,
      caseId,
      sequence: row.sequence,
      decision: stringFrom(payload.decision, row.action),
      // The database records who decided by id; the interface resolves the name.
      decidedBy: row.actor_id ?? '',
      decidedAt: row.created_at,
      evidence: stringFrom(payload.evidence),
      amounts: {
        identified: numberFrom(rawAmounts.identified),
        approved: numberFrom(rawAmounts.approved),
        received: numberFrom(rawAmounts.received),
      },
      outcome: stringFrom(payload.outcome),
      prevHash: row.prev_hash,
      hash: row.hash,
    }
  })
}

/** The database's verdict on a case's chain. Null when it could not be asked. */
export interface LedgerVerdict {
  ok: boolean
  entries: number
  brokenAt: number | null
  message: string
}

/**
 * Asks the database to walk the chain and recompute every hash.
 * The answer is the database's, because the database is what wrote it.
 */
export async function verifyCaseLedger(caseId: string): Promise<LedgerVerdict | null> {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('ledger_check', { p_case: caseId })
  if (error || !Array.isArray(data) || data.length === 0) return null
  const row = data[0] as { ok: boolean; entries: number; broken_at: number | null; message: string }
  return {
    ok: Boolean(row.ok),
    entries: numberFrom(row.entries),
    brokenAt: row.broken_at ?? null,
    message: row.message,
  }
}

/**
 * Records a decision. The database assigns the sequence number, the previous
 * hash and the new hash, so none of them can be set by hand.
 */
export async function recordLedgerEntry(
  caseId: string,
  entry: LedgerPayload
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'No database is connected.' }
  const { error } = await supabase.rpc('record_ledger_entry', {
    p_case: caseId,
    p_action: entry.decision,
    p_payload: entry,
  })
  if (error) return { ok: false, error: 'That decision could not be recorded.' }
  return { ok: true }
}

/**
 * File health, worked out from the rows actually stored.
 *
 * Rows, columns and completeness are counted from the data itself. The
 * problem counts come from the cleaning log, which the app writes when it
 * cleans a file — so a file that was never cleaned through the app honestly
 * reports no problems found rather than a guess.
 */
function healthFor(file: FileRow, rows: DataRow[], changes: CleaningChange[]): DataHealth {
  const own = rows.filter((r) => r.fileId === file.id)
  const columns = new Set<string>()
  let cells = 0
  let filled = 0
  for (const row of own) {
    for (const [key, value] of Object.entries(row.values)) {
      columns.add(key)
      cells += 1
      if (String(value ?? '').trim() !== '') filled += 1
    }
  }
  const ownChanges = changes.filter((c) => c.fileId === file.id && !c.undone)
  const countOf = (kind: string) => ownChanges.filter((c) => c.what.toLowerCase().includes(kind)).length

  return {
    rows: own.length,
    columns: columns.size,
    completeness: cells === 0 ? 0 : filled / cells,
    duplicates: countOf('repeat'),
    missingFields: countOf('blank'),
    dateProblems: countOf('date'),
    mixedCurrencies: 0,
    checkedAt: file.uploaded_at,
  }
}

// ---------------------------------------------------------------- audit trail

/** One row of the company audit trail, ready to show. */
export interface AuditTrailRow {
  action: string
  actorName: string
  detail: Record<string, unknown>
  at: string
}

/**
 * The company audit trail.
 *
 * `audit_events` is written by the database, in the same transaction as the
 * action it records (migration 0025), so this reads what actually happened
 * rather than what the browser remembers. Row level security scopes it to the
 * signed-in person's company, and only an admin may read it.
 *
 * Actor names come from a second query: the foreign key points at auth.users,
 * which PostgREST does not expose, so the join has to be done here. A person
 * who has since left shows as "Former member" rather than disappearing, because
 * an audit row that loses its author is worse than one with a placeholder.
 */
export async function loadAuditTrail(): Promise<AuditTrailRow[]> {
  if (!supabase) return []
  const { data: events, error } = await supabase
    .from('audit_events')
    .select('action, detail, created_at, actor_id')
    .order('created_at', { ascending: false })
    .limit(200)
  if (error || !events) return []

  const ids = Array.from(
    new Set(events.map((e) => e.actor_id).filter((v): v is string => Boolean(v))),
  )
  const names = new Map<string, string>()
  if (ids.length > 0) {
    const { data: people } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', ids)
    for (const p of people ?? []) names.set(p.id as string, p.full_name as string)
  }

  return events.map((e) => ({
    action: e.action as string,
    actorName: e.actor_id
      ? (names.get(e.actor_id as string) ?? 'Former member')
      : 'System',
    detail: (e.detail ?? {}) as Record<string, unknown>,
    at: e.created_at as string,
  }))
}

/**
 * Records that a case report was taken out of the system.
 *
 * The database writes the row, so an export cannot go unrecorded merely because
 * the browser forgot. This is the one audited event that has to start in the
 * browser, so it is best effort: a failed audit write is reported but does not
 * stop the person exporting. The events the database writes itself — approvals,
 * receipts, stage changes — cannot be skipped at all.
 */
export async function recordExport(
  caseId: string,
  kind: 'csv' | 'print',
): Promise<boolean> {
  if (!supabase) return false
  const { error } = await supabase.rpc('record_export', {
    p_case: caseId,
    p_kind: kind,
  })
  return !error
}
