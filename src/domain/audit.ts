/**
 * Reading the audit trail.
 *
 * `audit_events.action` is a stable machine string written by the database
 * (migration 0025). The screen shows a sentence, so the mapping lives here
 * rather than in a component, where it would be hard to test.
 */

const LABEL_KEYS: Record<string, string> = {
  'company.created': 'audit.company.created',
  'invitation.accepted': 'audit.invitation.accepted',
  'action.approved': 'audit.action.approved',
  'action.rejected': 'audit.action.rejected',
  'action.received': 'audit.action.received',
  'case.stage_changed': 'audit.case.stageChanged',
  'case.exported': 'audit.case.exported',
}

/** The dictionary key for an action, or a generic one when it is unfamiliar. */
export function auditLabelKey(action: string): string {
  return LABEL_KEYS[action] ?? 'audit.unknown'
}

/**
 * The thing the action was about, when the row carries one.
 *
 * Approvals and receipts name the action, so the trail reads "Approved the
 * action: Replace the depot roof" instead of a bare label. A row with no
 * subject just shows the label.
 */
export function auditSubject(detail: Record<string, unknown>): string | null {
  const title = detail?.title
  return typeof title === 'string' && title.trim().length > 0 ? title : null
}
