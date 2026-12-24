import type {
  AccessLevel,
  AppRole,
  BusinessCase,
  CaseMember,
  Person,
} from './types'

/**
 * Who may do what.
 *
 * This module is the single source of truth for the rules that the screen
 * applies. The same rules are written again in
 * `supabase/migrations/0002_policy.sql` so the database refuses a forbidden
 * action even if the screen is bypassed. Neither copy may be weakened to make
 * something pass.
 */

// ---------------------------------------------------------------- roles

export interface RoleMeta {
  key: AppRole
  /** Plain-language label used on screen. */
  label: string
  /** One sentence on what this person does. */
  summary: string
}

export const ROLE_META: Record<AppRole, RoleMeta> = {
  admin: {
    key: 'admin',
    label: 'Admin',
    summary: 'Sets up the company, invites people, controls access and security.',
  },
  analyst: {
    key: 'analyst',
    label: 'Analyst',
    summary: 'Loads data, cleans it, checks findings and proposes actions.',
  },
  executive: {
    key: 'executive',
    label: 'Executive',
    summary: 'Reviews the money at stake and approves or rejects actions.',
  },
  department_user: {
    key: 'department_user',
    label: 'Department user',
    summary: 'Handles the work for their own team, such as billing or collections.',
  },
}

/** Order used for lists and selects. */
export const ROLE_ORDER: AppRole[] = [
  'admin',
  'analyst',
  'executive',
  'department_user',
]

export const ACCESS_META: Record<AccessLevel, { label: string; summary: string }> = {
  none: { label: 'No access', summary: 'Cannot see this case.' },
  view: { label: 'View', summary: 'Can read the case.' },
  comment: { label: 'Comment', summary: 'Can read and leave comments.' },
  edit: { label: 'Edit', summary: 'Can work on the data and findings.' },
  approve: { label: 'Approve', summary: 'Can approve actions on this case.' },
}

export const ACCESS_ORDER: AccessLevel[] = ['none', 'view', 'comment', 'edit', 'approve']

// ---------------------------------------------------------------- capabilities

export type Capability =
  | 'create_case'
  | 'upload_data'
  | 'clean_data'
  | 'view_findings'
  | 'propose_action'
  | 'approve_action'
  | 'mark_received'
  | 'read_ledger'
  | 'read_audit'
  | 'export_report'
  | 'invite_people'
  | 'manage_company'
  | 'view_security_checkup'
  | 'view_portfolio'
  | 'hand_off_case'

export interface CapabilityMeta {
  key: Capability
  label: string
  /** What the capability lets a person do, in plain words. */
  summary: string
}

export const CAPABILITY_META: Record<Capability, CapabilityMeta> = {
  create_case: { key: 'create_case', label: 'Create a case', summary: 'Start a new piece of work.' },
  upload_data: { key: 'upload_data', label: 'Upload data', summary: 'Add CSV or Excel files to a case.' },
  clean_data: { key: 'clean_data', label: 'Clean data', summary: 'Fix blanks, duplicates and wrong dates.' },
  view_findings: { key: 'view_findings', label: 'View findings', summary: 'See what the checks found and the evidence.' },
  propose_action: { key: 'propose_action', label: 'Propose an action', summary: 'Suggest what to do about a finding.' },
  approve_action: { key: 'approve_action', label: 'Approve an action', summary: 'Sign off or reject a proposed action.' },
  mark_received: { key: 'mark_received', label: 'Mark money received', summary: 'Confirm money landed, with evidence.' },
  read_ledger: { key: 'read_ledger', label: 'Read the Decision Ledger', summary: 'See every decision ever made.' },
  read_audit: { key: 'read_audit', label: 'Read the audit trail', summary: 'See who did what, and when.' },
  export_report: { key: 'export_report', label: 'Export a report', summary: 'Download or print a plain-language report.' },
  invite_people: { key: 'invite_people', label: 'Invite people', summary: 'Add people to the company.' },
  manage_company: { key: 'manage_company', label: 'Set up the company', summary: 'Change company details and access.' },
  view_security_checkup: { key: 'view_security_checkup', label: 'Security check-up', summary: 'See second-step coverage and unused accounts.' },
  view_portfolio: { key: 'view_portfolio', label: 'Portfolio view', summary: 'See all cases at a glance.' },
  hand_off_case: { key: 'hand_off_case', label: 'Hand off a case', summary: 'Give a case to someone else with a note.' },
}

/**
 * The default access matrix from the product brief. `admin` and `executive`
 * are adjusted per case by case membership, which is why this table is the
 * default rather than the whole answer.
 */
export const ACCESS_MATRIX: Record<
  Capability,
  Record<AppRole, boolean>
> = {
  create_case: { admin: true, analyst: true, executive: false, department_user: false },
  upload_data: { admin: true, analyst: true, executive: false, department_user: false },
  clean_data: { admin: true, analyst: true, executive: false, department_user: false },
  view_findings: { admin: true, analyst: true, executive: true, department_user: false },
  propose_action: { admin: false, analyst: true, executive: false, department_user: true },
  approve_action: { admin: true, analyst: false, executive: true, department_user: false },
  mark_received: { admin: false, analyst: false, executive: false, department_user: true },
  read_ledger: { admin: true, analyst: true, executive: true, department_user: true },
  read_audit: { admin: true, analyst: false, executive: false, department_user: false },
  export_report: { admin: true, analyst: true, executive: true, department_user: true },
  invite_people: { admin: true, analyst: false, executive: false, department_user: false },
  manage_company: { admin: true, analyst: false, executive: false, department_user: false },
  view_security_checkup: { admin: true, analyst: false, executive: false, department_user: false },
  view_portfolio: { admin: true, analyst: true, executive: true, department_user: false },
  hand_off_case: { admin: true, analyst: true, executive: false, department_user: false },
}

/** Capabilities that only apply inside a case. */
export const CASE_SCOPED: Capability[] = [
  'upload_data',
  'clean_data',
  'view_findings',
  'propose_action',
  'approve_action',
  'mark_received',
  'read_ledger',
  'export_report',
  'hand_off_case',
]

/** Capabilities that apply to the whole company. */
export const COMPANY_SCOPED: Capability[] = [
  'create_case',
  'read_audit',
  'invite_people',
  'manage_company',
  'view_security_checkup',
  'view_portfolio',
]

export function roleCan(role: AppRole, capability: Capability): boolean {
  return ACCESS_MATRIX[capability][role]
}

// ---------------------------------------------------------------- membership

/** The level a person holds on one case. Missing means no access. */
export function accessOnCase(personId: string, members: CaseMember[]): AccessLevel {
  return members.find((m) => m.personId === personId)?.access ?? 'none'
}

const ACCESS_RANK: Record<AccessLevel, number> = {
  none: 0,
  view: 1,
  comment: 2,
  edit: 3,
  approve: 4,
}

/** True when the person holds at least the given level on the case. */
export function hasAccessAtLeast(
  personId: string,
  members: CaseMember[],
  minimum: AccessLevel
): boolean {
  return ACCESS_RANK[accessOnCase(personId, members)] >= ACCESS_RANK[minimum]
}

/** True when the person can see the case at all. */
export function canSeeCase(personId: string, members: CaseMember[]): boolean {
  return accessOnCase(personId, members) !== 'none'
}

/**
 * Whether a person may use a capability inside a case.
 *
 * Department users only ever see their own team's work, so a membership that
 * names a team limits them to that team's findings and tasks.
 */
export function canInCase(
  person: Person,
  members: CaseMember[],
  capability: Capability,
  opts: { team?: string } = {}
): boolean {
  if (!roleCan(person.role, capability)) return false

  // Company-level powers an admin holds are granted through membership too.
  if (person.role === 'admin' || person.role === 'analyst') {
    // Admins and analysts need at least view on the case to act inside it.
    if (!canSeeCase(person.id, members)) return false
  }

  switch (capability) {
    case 'view_findings':
    case 'read_ledger':
    case 'export_report':
      // Department users see only their own team's items.
      if (person.role === 'department_user') {
        return canSeeCase(person.id, members) && (!opts.team || memberCoversTeam(person.id, members, opts.team))
      }
      return canSeeCase(person.id, members)
    case 'upload_data':
    case 'clean_data':
      return hasAccessAtLeast(person.id, members, 'edit')
    case 'propose_action':
      return hasAccessAtLeast(person.id, members, 'edit')
    case 'approve_action':
      return hasAccessAtLeast(person.id, members, 'approve')
    case 'mark_received':
      return hasAccessAtLeast(person.id, members, 'edit')
    case 'hand_off_case':
      return hasAccessAtLeast(person.id, members, 'edit')
    default:
      return canSeeCase(person.id, members)
  }
}

/** True when this person's membership covers the given team. */
export function memberCoversTeam(
  personId: string,
  members: CaseMember[],
  team: string
): boolean {
  const membership = members.find((m) => m.personId === personId)
  if (!membership) return false
  // A membership with no team set covers the whole case.
  return !membership.team || membership.team === team
}

/** The teams a person can act for on a case. Empty means every team. */
export function teamsFor(personId: string, members: CaseMember[]): string[] {
  const membership = members.find((m) => m.personId === personId)
  if (!membership) return []
  return membership.team ? [membership.team] : []
}

// ---------------------------------------------------------------- separation of duties

export interface SeparationOfDutiesError {
  code:
    | 'cannot_approve_own_proposal'
    | 'cannot_approve_as_proposer'
    | 'cannot_receive_as_approver'
    | 'not_permitted'
  message: string
}

export class PolicyError extends Error {
  code: SeparationOfDutiesError['code']
  constructor(code: SeparationOfDutiesError['code'], message: string) {
    super(message)
    this.name = 'PolicyError'
    this.code = code
  }
}

/**
 * The hard rule: the person who proposes an action cannot approve it, the
 * person who approves cannot mark money as received, and nobody approves
 * their own work.
 *
 * The same three checks live in the database as constraints and triggers.
 */
export function assertCanApprove(
  action: { proposedBy: string; approverId?: string },
  approver: Person,
  members: CaseMember[]
): void {
  if (!canInCase(approver, members, 'approve_action')) {
    throw new PolicyError('not_permitted', 'You do not have the right to approve on this case.')
  }
  if (action.proposedBy === approver.id) {
    throw new PolicyError(
      'cannot_approve_own_proposal',
      'You proposed this action, so you cannot approve it. Ask someone else to review it.'
    )
  }
  if (action.approverId && action.approverId !== approver.id) {
    throw new PolicyError('not_permitted', 'This action is assigned to someone else to approve.')
  }
}

export function assertCanMarkReceived(
  action: { approvedBy?: string; proposedBy: string },
  receiver: Person,
  members: CaseMember[]
): void {
  if (!canInCase(receiver, members, 'mark_received')) {
    throw new PolicyError('not_permitted', 'You do not have the right to mark money received on this case.')
  }
  if (!action.approvedBy) {
    throw new PolicyError('not_permitted', 'This action has not been approved yet, so no money can be counted.')
  }
  if (action.approvedBy === receiver.id) {
    throw new PolicyError(
      'cannot_receive_as_approver',
      'You approved this action, so you cannot also mark the money received. Someone else must confirm it.'
    )
  }
}

/** Pure check used by the screen to show or hide an approve button. */
export function mayApprove(
  action: { proposedBy: string; approverId?: string },
  person: Person,
  members: CaseMember[]
): boolean {
  return (
    canInCase(person, members, 'approve_action') &&
    action.proposedBy !== person.id &&
    (!action.approverId || action.approverId === person.id)
  )
}

/** Pure check used by the screen to show or hide a mark-received button. */
export function mayMarkReceived(
  action: { approvedBy?: string },
  person: Person,
  members: CaseMember[]
): boolean {
  return (
    !!action.approvedBy &&
    canInCase(person, members, 'mark_received') &&
    action.approvedBy !== person.id
  )
}

// ---------------------------------------------------------------- home screen

export type AttentionReason = 'waiting_on_you' | 'your_turn' | 'deadline' | 'new_finding'

export interface AttentionItem {
  caseId: string
  caseName: string
  reason: AttentionReason
  what: string
  since: string
}

/**
 * What needs this person's attention today.
 * Executives see approvals, analysts see data and findings to check,
 * department users see only their team's tasks.
 */
export function attentionFor(
  person: Person,
  cases: BusinessCase[],
  limit = 3
): AttentionItem[] {
  const items: AttentionItem[] = []

  for (const c of cases) {
    if (!canSeeCase(person.id, c.members)) continue

    if (c.waitingOnId === person.id) {
      items.push({
        caseId: c.id,
        caseName: c.name,
        reason: 'waiting_on_you',
        what: c.waitingOnReason ?? 'This case is waiting on you.',
        since: c.lastActivityAt,
      })
      continue
    }

    if (person.role === 'executive' && canInCase(person, c.members, 'approve_action')) {
      items.push({
        caseId: c.id,
        caseName: c.name,
        reason: 'your_turn',
        what: 'You have actions to approve on this case.',
        since: c.lastActivityAt,
      })
      continue
    }

    if (person.role === 'analyst' && canInCase(person, c.members, 'clean_data')) {
      items.push({
        caseId: c.id,
        caseName: c.name,
        reason: 'new_finding',
        what: 'New findings are ready for you to check.',
        since: c.lastActivityAt,
      })
      continue
    }

    if (
      person.role === 'department_user' &&
      canInCase(person, c.members, 'mark_received')
    ) {
      items.push({
        caseId: c.id,
        caseName: c.name,
        reason: 'your_turn',
        what: 'You have work to finish for your team on this case.',
        since: c.lastActivityAt,
      })
    }
  }

  return items
    .sort((a, b) => b.since.localeCompare(a.since))
    .slice(0, limit)
}
