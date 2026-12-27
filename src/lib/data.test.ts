import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * The write path for actions, approvals and receipts.
 *
 * These tests pin the contract between the browser and the database: the exact
 * function name and parameter names each write sends. A typo here — `caseId`
 * instead of `p_case`, say — is invisible to TypeScript, because the arguments
 * are passed to a loosely typed `rpc`, and it fails only when a real person
 * presses a real button. The names below are the ones the database functions
 * were created with, verified against the live schema.
 *
 * The database enforces who may do what; these tests check that the browser
 * asks correctly and turns a refusal into a sentence a person can read.
 */

// vi.mock is hoisted above the imports, so the spy has to be created inside a
// hoisted block to exist by the time the factory runs.
const { rpc, storageUpload, storageSignedUrl } = vi.hoisted(() => ({
  rpc: vi.fn(),
  storageUpload: vi.fn(),
  storageSignedUrl: vi.fn(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc,
    storage: {
      from: () => ({ upload: storageUpload, createSignedUrl: storageSignedUrl }),
    },
  },
  supabaseConfigured: true,
  readDatabaseHealth: vi.fn(),
}))

import {
  caseFilePath,
  createRemoteFileDownloadUrl,
  decideRemoteAction,
  markRemoteReceived,
  proposeRemoteAction,
  saveRemoteFile,
  setRemoteCaseStage,
  undoRemoteCleaningChange,
  uploadRemoteFileObject,
} from './data'

/** The arguments of the single rpc call the last write made. */
function lastCall(): [string, Record<string, unknown>] {
  expect(rpc).toHaveBeenCalledTimes(1)
  return rpc.mock.calls[0] as [string, Record<string, unknown>]
}

/** Makes the next rpc call fail with a database message. */
function refuseWith(message: string): void {
  rpc.mockResolvedValue({ data: null, error: { message } })
}

beforeEach(() => {
  rpc.mockReset()
  rpc.mockResolvedValue({ data: null, error: null })
})

describe('proposeRemoteAction', () => {
  it('sends the case, title, amount and currency the database expects', async () => {
    const result = await proposeRemoteAction({
      caseId: 'case-1',
      title: 'Recover duplicate payments',
      detail: 'Three payments matched twice',
      amount: 450000,
      currency: 'NGN',
    })

    expect(result).toEqual({ ok: true })
    expect(lastCall()).toEqual([
      'propose_action',
      {
        p_case: 'case-1',
        p_title: 'Recover duplicate payments',
        p_detail: 'Three payments matched twice',
        p_amount: 450000,
        p_currency: 'NGN',
        p_finding: null,
      },
    ])
  })

  it('passes a finding through when the action answers one', async () => {
    await proposeRemoteAction({
      caseId: 'case-1',
      findingId: 'finding-7',
      title: 'Recover duplicate payments',
      detail: '',
      amount: 0,
      currency: 'NGN',
    })

    expect(lastCall()[1].p_finding).toBe('finding-7')
  })
})

describe('decideRemoteAction', () => {
  it('sends the action, the decision and the reason', async () => {
    const result = await decideRemoteAction('action-9', 'approved', '')

    expect(result).toEqual({ ok: true })
    expect(lastCall()).toEqual([
      'approve_action',
      { p_action: 'action-9', p_decision: 'approved', p_reason: '' },
    ])
  })

  it('keeps the reason when a decision is rejected', async () => {
    await decideRemoteAction('action-9', 'rejected', 'Already recovered in Q1')

    expect(lastCall()[1]).toEqual({
      p_action: 'action-9',
      p_decision: 'rejected',
      p_reason: 'Already recovered in Q1',
    })
  })
})

describe('markRemoteReceived', () => {
  it('sends the amount and the evidence', async () => {
    const result = await markRemoteReceived('action-9', 450000, 'bank ref 9911')

    expect(result).toEqual({ ok: true })
    expect(lastCall()).toEqual([
      'mark_received',
      { p_action: 'action-9', p_amount: 450000, p_evidence: 'bank ref 9911' },
    ])
  })
})

describe('setRemoteCaseStage', () => {
  it('sends the case, the stage and why it moved', async () => {
    const result = await setRemoteCaseStage('case-1', 'approval', 'ready for review')

    expect(result).toEqual({ ok: true })
    expect(lastCall()).toEqual([
      'set_case_stage',
      { p_case: 'case-1', p_stage: 'approval', p_reason: 'ready for review' },
    ])
  })
})

describe('refusals from the database', () => {
  const cases: Array<[string, string]> = [
    ['You cannot approve work you proposed yourself.', 'You cannot approve work you proposed yourself. Ask someone else.'],
    ['You cannot confirm receipt of money you approved yourself.', 'You approved this money, so someone else must confirm it arrived.'],
    ['Money can only be marked received after approval.', 'Money can only be marked received after it has been approved.'],
    ['You do not have permission to propose actions in this case.', 'You do not have permission to do that on this case.'],
    ['That action was not found.', 'That could not be found.'],
    ['Unknown decision.', 'That decision is not one this case accepts.'],
    ['Give the action a title.', 'Give the action a title.'],
  ]

  it.each(cases)('turns %s into a plain sentence', async (databaseMessage, expected) => {
    refuseWith(databaseMessage)

    const result = await proposeRemoteAction({
      caseId: 'case-1',
      title: 'x',
      detail: '',
      amount: 0,
      currency: 'NGN',
    })

    expect(result).toEqual({ ok: false, error: expected })
  })

  it('falls back to a neutral sentence rather than showing a database error', async () => {
    refuseWith('relation "actions" does not exist')

    const result = await proposeRemoteAction({
      caseId: 'case-1',
      title: 'x',
      detail: '',
      amount: 0,
      currency: 'NGN',
    })

    expect(result).toEqual({
      ok: false,
      error: 'That change could not be saved. Please try again.',
    })
  })

  it('maps refusals the same way on every write', async () => {
    refuseWith('You cannot approve work you proposed yourself.')

    expect(await decideRemoteAction('action-9', 'approved', '')).toEqual({
      ok: false,
      error: 'You cannot approve work you proposed yourself. Ask someone else.',
    })
  })
})

describe('saveRemoteFile', () => {
  it('sends the file, its rows and its cleaning changes', async () => {
    const result = await saveRemoteFile({
      caseId: 'case-1',
      name: 'work-done.csv',
      kind: 'csv',
      sizeBytes: 2048,
      health: 'needs_review',
      rows: [
        {
          rowNumber: 2,
          raw: { customer: ' Acme ', invoiced: '100' },
          values: { customer: 'Acme', invoiced: '100' },
        },
      ],
      changes: [{ kind: 'trim', detail: 'Removed spaces at the start and end' }],
    })

    expect(result).toEqual({ ok: true })
    expect(lastCall()).toEqual([
      'save_uploaded_file',
      {
        p_case: 'case-1',
        p_name: 'work-done.csv',
        p_kind: 'csv',
        p_size_bytes: 2048,
        p_health: 'needs_review',
        p_rows: [
          {
            row_number: 2,
            raw: { customer: ' Acme ', invoiced: '100' },
            values_parsed: { customer: 'Acme', invoiced: '100' },
          },
        ],
        p_changes: [{ kind: 'trim', detail: 'Removed spaces at the start and end' }],
        p_storage_path: null,
      },
    ])
  })

  it('keeps the original values beside the cleaned ones', async () => {
    await saveRemoteFile({
      caseId: 'case-1',
      name: 'work-done.csv',
      kind: 'csv',
      sizeBytes: 10,
      health: 'healthy',
      rows: [{ rowNumber: 3, raw: { a: ' x ' }, values: { a: 'x' } }],
      changes: [],
    })

    // A cleaned figure has to be traceable back to the spreadsheet, so the
    // original is sent as well as the cleaned value.
    const rows = lastCall()[1].p_rows as Array<Record<string, unknown>>
    expect(rows[0]).toMatchObject({
      raw: { a: ' x ' },
      values_parsed: { a: 'x' },
    })
  })

  it('turns a refusal into a plain sentence', async () => {
    refuseWith('You do not have permission to add files to this case.')

    const result = await saveRemoteFile({
      caseId: 'case-1',
      name: 'work-done.csv',
      kind: 'csv',
      sizeBytes: 10,
      health: 'healthy',
      rows: [],
      changes: [],
    })

    expect(result).toEqual({
      ok: false,
      error: 'You do not have permission to add files to this case.',
    })
  })

  it('names the file type problem rather than a generic error', async () => {
    refuseWith('That file type is not supported.')

    const result = await saveRemoteFile({
      caseId: 'case-1',
      name: 'notes.txt',
      kind: 'csv',
      sizeBytes: 10,
      health: 'healthy',
      rows: [],
      changes: [],
    })

    expect(result).toEqual({ ok: false, error: 'That file type is not supported.' })
  })
})

describe('keeping the original file', () => {
  beforeEach(() => {
    storageUpload.mockReset()
    storageSignedUrl.mockReset()
  })

  it('puts the case first in the path, because that is what decides access', () => {
    expect(caseFilePath('case-1', 'obj-9')).toBe('case-1/obj-9')
  })

  it('uploads the bytes to the case folder under a name that cannot clash', async () => {
    storageUpload.mockResolvedValue({ data: {}, error: null })
    const file = new File(['a,b'], 'work done.csv', { type: 'text/csv' })

    const result = await uploadRemoteFileObject('case-1', 'obj-9', file)

    expect(result).toEqual({ ok: true })
    expect(storageUpload).toHaveBeenCalledWith(
      'case-1/obj-9',
      file,
      expect.objectContaining({ contentType: 'text/csv', upsert: false })
    )
  })

  it('never overwrites an existing object', async () => {
    storageUpload.mockResolvedValue({ data: {}, error: null })

    await uploadRemoteFileObject('case-1', 'obj-9', new File(['x'], 'x.csv'))

    expect(storageUpload.mock.calls[0][2].upsert).toBe(false)
  })

  it('turns a permission refusal into a sentence about the case', async () => {
    storageUpload.mockResolvedValue({
      data: null,
      error: { message: 'new row violates row-level security policy for table "objects"' },
    })

    const result = await uploadRemoteFileObject('case-1', 'obj-9', new File(['x'], 'x.csv'))

    expect(result).toEqual({
      ok: false,
      error: 'You do not have permission to add files to this case.',
    })
  })

  it('asks for a short-lived download link rather than a public url', async () => {
    storageSignedUrl.mockResolvedValue({
      data: { signedUrl: 'https://example.supabase.co/signed/abc?token=xyz' },
      error: null,
    })

    const result = await createRemoteFileDownloadUrl('case-1/obj-9')

    expect(result).toEqual({
      ok: true,
      url: 'https://example.supabase.co/signed/abc?token=xyz',
    })
    // 300 seconds: long enough to start a download, short enough to be useless
    // if it is pasted somewhere.
    expect(storageSignedUrl).toHaveBeenCalledWith('case-1/obj-9', 300)
  })

  it('says so when the original is no longer there', async () => {
    storageSignedUrl.mockResolvedValue({ data: null, error: { message: 'Object not found' } })

    const result = await createRemoteFileDownloadUrl('case-1/gone')

    expect(result).toEqual({ ok: false, error: 'That file is no longer available.' })
  })
})

describe('saveRemoteFile and the original', () => {
  it('records where the original was stored', async () => {
    await saveRemoteFile({
      caseId: 'case-1',
      name: 'work-done.csv',
      kind: 'csv',
      sizeBytes: 2048,
      health: 'healthy',
      storagePath: 'case-1/obj-9',
      rows: [],
      changes: [],
    })

    expect(lastCall()[1].p_storage_path).toBe('case-1/obj-9')
  })

  it('saves the rows even when the original could not be stored', async () => {
    await saveRemoteFile({
      caseId: 'case-1',
      name: 'work-done.csv',
      kind: 'csv',
      sizeBytes: 2048,
      health: 'healthy',
      storagePath: null,
      rows: [],
      changes: [],
    })

    expect(lastCall()[1].p_storage_path).toBeNull()
  })

  it('passes on a refusal about a path that belongs to another case', async () => {
    refuseWith('That file does not belong to this case.')

    const result = await saveRemoteFile({
      caseId: 'case-1',
      name: 'work-done.csv',
      kind: 'csv',
      sizeBytes: 10,
      health: 'healthy',
      storagePath: 'case-2/obj-9',
      rows: [],
      changes: [],
    })

    expect(result).toEqual({
      ok: false,
      error: 'That file does not belong to this case.',
    })
  })
})

describe('undoRemoteCleaningChange', () => {
  it('sends the change id', async () => {
    const result = await undoRemoteCleaningChange('change-4')

    expect(result).toEqual({ ok: true })
    expect(lastCall()).toEqual(['undo_cleaning_change', { p_change: 'change-4' }])
  })
})

// The "no database connected" guard in each write is deliberately not tested
// here. Reaching it means loading ./data with a null client, which needs a
// re-import under a different mock — and that does not work in the browser test
// environment this project runs in. The guard is three lines and the sample
// path never reaches it, so it is not worth a test that only passes in one
// environment.
