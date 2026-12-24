import type { AccessLevel, BusinessCase, CaseMember, CaseStage, Sector } from '@/domain/types'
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
