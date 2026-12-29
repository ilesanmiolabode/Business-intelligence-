import { describe, expect, it } from 'vitest'
import { auditLabelKey, auditSubject } from './audit'

describe('audit labels', () => {
  it('names every event the database writes', () => {
    expect(auditLabelKey('company.created')).toBe('audit.company.created')
    expect(auditLabelKey('invitation.accepted')).toBe('audit.invitation.accepted')
    expect(auditLabelKey('action.approved')).toBe('audit.action.approved')
    expect(auditLabelKey('action.rejected')).toBe('audit.action.rejected')
    expect(auditLabelKey('action.received')).toBe('audit.action.received')
    expect(auditLabelKey('case.stage_changed')).toBe('audit.case.stageChanged')
    expect(auditLabelKey('case.exported')).toBe('audit.case.exported')
  })

  it('falls back to a generic label rather than showing a raw action string', () => {
    expect(auditLabelKey('something.new')).toBe('audit.unknown')
    expect(auditLabelKey('')).toBe('audit.unknown')
  })

  it('takes the subject from the detail when there is one', () => {
    expect(auditSubject({ title: 'Replace the depot roof' })).toBe(
      'Replace the depot roof',
    )
  })

  it('has no subject when the detail carries none', () => {
    expect(auditSubject({})).toBeNull()
    expect(auditSubject({ title: '' })).toBeNull()
    expect(auditSubject({ title: '   ' })).toBeNull()
    expect(auditSubject({ title: 42 })).toBeNull()
  })
})
