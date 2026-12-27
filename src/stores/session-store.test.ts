import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SAMPLE_CASES, SAMPLE_PEOPLE } from '@/domain/sample-data'

/**
 * Which path a write takes: the browser's copy, or the database.
 *
 * The store has two ways to record a change: the sample path, which writes to
 * the browser's own copy of the data, and the real path, which asks the
 * database. They must not be mixed up. If the store took the sample path for a
 * real case, the screen would show a change that was never saved anywhere —
 * someone would believe money was in motion, or a file was stored, when it was
 * not. If it took the real path for a sample case, the demo would try to write
 * to a database it has no business writing to.
 *
 * The database decides who may do what; these tests check that the store asks
 * the database at all, and that it writes nothing locally when it does.
 */

const {
  proposeRemoteAction,
  recordLedgerEntry,
  listMyCases,
  loadCaseWorkspace,
  loadCaseLedger,
  loadCompanyPeople,
  createCase,
  decideRemoteAction,
  markRemoteReceived,
  setRemoteCaseStage,
  verifyCaseLedger,
  saveRemoteFile,
  undoRemoteCleaningChange,
  createRemoteFileDownloadUrl,
} = vi.hoisted(() => ({
  proposeRemoteAction: vi.fn(),
  recordLedgerEntry: vi.fn(),
  listMyCases: vi.fn(),
  loadCaseWorkspace: vi.fn(),
  loadCaseLedger: vi.fn(),
  loadCompanyPeople: vi.fn(),
  createCase: vi.fn(),
  decideRemoteAction: vi.fn(),
  markRemoteReceived: vi.fn(),
  setRemoteCaseStage: vi.fn(),
  verifyCaseLedger: vi.fn(),
  saveRemoteFile: vi.fn(),
  undoRemoteCleaningChange: vi.fn(),
  createRemoteFileDownloadUrl: vi.fn(),
}))

vi.mock('@/lib/data', () => ({
  createCase,
  createRemoteFileDownloadUrl,
  decideRemoteAction,
  listMyCases,
  loadCaseLedger,
  loadCaseWorkspace,
  loadCompanyPeople,
  markRemoteReceived,
  proposeRemoteAction,
  recordLedgerEntry,
  saveRemoteFile,
  setRemoteCaseStage,
  undoRemoteCleaningChange,
  verifyCaseLedger,
}))

import { useSessionStore } from './session-store'

/** A signed-in person working on real company records. */
const realPerson = { ...SAMPLE_PEOPLE[0], id: 'real-person', name: 'Real Person' }

/** The case they are working on, as the database would return it. */
const remoteCase = { ...SAMPLE_CASES[0], id: 'case-real', name: 'Real case' }

function signInToRealCase(): void {
  useSessionStore.setState({
    signedIn: true,
    realPerson,
    sampleMode: false,
    currentPersonId: realPerson.id,
    cases: [remoteCase],
    actions: [],
    ledger: [],
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  proposeRemoteAction.mockResolvedValue({ ok: true })
  recordLedgerEntry.mockResolvedValue({ ok: true })
  listMyCases.mockResolvedValue([])
  loadCaseWorkspace.mockResolvedValue(undefined)
  loadCaseLedger.mockResolvedValue([])
  loadCompanyPeople.mockResolvedValue([])
  createCase.mockResolvedValue({ ok: true })
  saveRemoteFile.mockResolvedValue({ ok: true })
  undoRemoteCleaningChange.mockResolvedValue({ ok: true })
  createRemoteFileDownloadUrl.mockResolvedValue({
    ok: true,
    url: 'https://example.supabase.co/signed/abc?token=xyz',
  })
})

describe('a real case', () => {
  it('asks the database to record the proposal', async () => {
    signInToRealCase()

    const result = await useSessionStore.getState().proposeAction({
      caseId: 'case-real',
      title: 'Recover duplicate payments',
      detail: 'Three payments matched twice',
      amount: 450000,
      currency: 'NGN',
    })

    expect(result).toEqual({ ok: true })
    expect(proposeRemoteAction).toHaveBeenCalledWith({
      caseId: 'case-real',
      findingId: undefined,
      title: 'Recover duplicate payments',
      detail: 'Three payments matched twice',
      amount: 450000,
      currency: 'NGN',
    })
  })

  it('writes nothing to the browser copy, so the screen cannot show an action that was never saved', async () => {
    signInToRealCase()

    await useSessionStore.getState().proposeAction({
      caseId: 'case-real',
      title: 'Recover duplicate payments',
      detail: '',
      amount: 450000,
      currency: 'NGN',
    })

    expect(useSessionStore.getState().actions).toHaveLength(0)
  })

  it('records the decision in the ledger once the database has it', async () => {
    signInToRealCase()

    await useSessionStore.getState().proposeAction({
      caseId: 'case-real',
      title: 'Recover duplicate payments',
      detail: '',
      amount: 450000,
      currency: 'NGN',
    })

    expect(recordLedgerEntry).toHaveBeenCalledTimes(1)
    expect(recordLedgerEntry.mock.calls[0][0]).toBe('case-real')
    expect(recordLedgerEntry.mock.calls[0][1]).toMatchObject({
      decision: 'Proposed: Recover duplicate payments',
    })
  })

  it('passes a refusal back and records no decision, so a rejected write leaves no trace', async () => {
    signInToRealCase()
    proposeRemoteAction.mockResolvedValue({
      ok: false,
      error: 'You do not have permission to do that on this case.',
    })

    const result = await useSessionStore.getState().proposeAction({
      caseId: 'case-real',
      title: 'Recover duplicate payments',
      detail: '',
      amount: 450000,
      currency: 'NGN',
    })

    expect(result).toEqual({
      ok: false,
      error: 'You do not have permission to do that on this case.',
    })
    expect(recordLedgerEntry).not.toHaveBeenCalled()
    expect(useSessionStore.getState().actions).toHaveLength(0)
  })
})

describe('a sample case', () => {
  it('stays in the browser and never touches the database', async () => {
    const sampleCase = SAMPLE_CASES[0]
    const member = sampleCase.members[0]

    useSessionStore.setState({
      signedIn: true,
      realPerson,
      sampleMode: true,
      viewingAsId: member.personId,
      currentPersonId: member.personId,
      cases: SAMPLE_CASES,
      actions: [],
      ledger: [],
    })

    await useSessionStore.getState().proposeAction({
      caseId: sampleCase.id,
      title: 'Recover duplicate payments',
      detail: '',
      amount: 450000,
      currency: 'NGN',
    })

    // Assert the local write really happened. Without this the test would also
    // pass if the action had bailed out early for an unrelated reason, and
    // "the database was not called" would prove nothing.
    expect(useSessionStore.getState().actions).toHaveLength(1)
    expect(useSessionStore.getState().actions[0]).toMatchObject({
      caseId: sampleCase.id,
      title: 'Recover duplicate payments',
      amount: { amount: 450000, currency: 'NGN' },
    })

    expect(proposeRemoteAction).not.toHaveBeenCalled()
    expect(recordLedgerEntry).not.toHaveBeenCalled()
  })
})

describe('uploading a file', () => {
  /** One uploaded row, as the browser hands it to the store. */
  const uploadedRow = {
    id: 'row-1',
    caseId: 'case-real',
    fileId: 'file-1',
    sourceRow: 2,
    values: { customer: 'Acme', invoiced: '100' },
  }

  /** The same row as it arrived, before cleaning. */
  const originalRow = { customer: ' Acme ', invoiced: '100' }

  const uploadedChange = {
    id: 'change-1',
    fileId: 'file-1',
    column: 'customer',
    row: 2,
    what: 'Removed spaces at the start and end',
    before: '" Acme "',
    after: '"Acme"',
    appliedBy: 'someone',
    appliedAt: '2026-01-01T00:00:00.000Z',
    undone: false,
  }

  const cleanHealth = {
    rows: 1,
    columns: 2,
    completeness: 1,
    duplicates: 0,
    missingFields: 0,
    dateProblems: 0,
    mixedCurrencies: 0,
    checkedAt: '2026-01-01T00:00:00.000Z',
  }

  const upload = (overrides: Record<string, unknown> = {}) =>
    useSessionStore.getState().addFile('case-real', {
      fileId: 'file-1',
      name: 'work-done.csv',
      kind: 'csv',
      sizeBytes: 2048,
      rowCount: 1,
      rows: [uploadedRow],
      rawRows: [originalRow],
      changes: [uploadedChange],
      health: cleanHealth,
      ...overrides,
    } as never)

  it('saves the file, its rows and its cleaning changes to the database', async () => {
    signInToRealCase()

    const result = await upload()

    expect(result).toEqual({ ok: true })
    expect(saveRemoteFile).toHaveBeenCalledWith({
      caseId: 'case-real',
      name: 'work-done.csv',
      kind: 'csv',
      sizeBytes: 2048,
      health: 'healthy',
      rows: [
        {
          rowNumber: 2,
          raw: { customer: ' Acme ', invoiced: '100' },
          values: { customer: 'Acme', invoiced: '100' },
        },
      ],
      changes: [{ kind: 'clean', detail: 'Removed spaces at the start and end' }],
      storagePath: null,
    })
  })

  it('pairs each cleaned row with the values it came from', async () => {
    signInToRealCase()

    await upload()

    const sent = saveRemoteFile.mock.calls[0][0]
    expect(sent.rows[0].raw).toEqual(originalRow)
    expect(sent.rows[0].values).toEqual(uploadedRow.values)
  })

  it('marks a file with problems as needing review', async () => {
    signInToRealCase()

    await upload({ health: { ...cleanHealth, duplicates: 1 } })

    expect(saveRemoteFile.mock.calls[0][0].health).toBe('needs_review')
  })

  it('writes nothing to the browser copy, so the screen cannot show a file that was never saved', async () => {
    signInToRealCase()

    await upload()

    expect(useSessionStore.getState().dataFiles).toHaveLength(0)
    expect(useSessionStore.getState().dataRows).toHaveLength(0)
  })

  it('passes a refusal back rather than pretending the file was saved', async () => {
    signInToRealCase()
    saveRemoteFile.mockResolvedValue({
      ok: false,
      error: 'You do not have permission to add files to this case.',
    })

    const result = await upload()

    expect(result).toEqual({
      ok: false,
      error: 'You do not have permission to add files to this case.',
    })
    expect(useSessionStore.getState().dataFiles).toHaveLength(0)
  })

  it('keeps a sample upload in the browser', async () => {
    const sampleCase = SAMPLE_CASES[0]
    const member = sampleCase.members[0]

    useSessionStore.setState({
      signedIn: true,
      realPerson,
      sampleMode: true,
      viewingAsId: member.personId,
      currentPersonId: member.personId,
      cases: SAMPLE_CASES,
      dataFiles: [],
      dataRows: [],
      cleaningChanges: [],
    })

    await upload()

    expect(saveRemoteFile).not.toHaveBeenCalled()
    expect(useSessionStore.getState().dataFiles).toHaveLength(1)
  })
})

describe('undoing a cleaning change', () => {
  it('asks the database for a real case', async () => {
    signInToRealCase()
    useSessionStore.setState({
      dataFiles: [{ ...remoteCase, id: 'file-1', caseId: 'case-real' } as never],
      cleaningChanges: [
        {
          id: 'change-1',
          fileId: 'file-1',
          column: 'customer',
          row: 2,
          what: 'Removed spaces at the start and end',
          before: '" Acme "',
          after: '"Acme"',
          appliedBy: 'someone',
          appliedAt: '2026-01-01T00:00:00.000Z',
          undone: false,
        },
      ],
    })

    const result = await useSessionStore.getState().undoCleaningChange('change-1')

    expect(result).toEqual({ ok: true })
    expect(undoRemoteCleaningChange).toHaveBeenCalledWith('change-1')
  })
})

describe('downloading the original of a file', () => {
  /** A stored file, as the case workspace would return it. */
  const storedFile = {
    id: 'file-1',
    caseId: 'case-real',
    name: 'work-done.csv',
    kind: 'csv',
    sizeBytes: 2048,
    rowCount: 2,
    uploadedBy: 'Someone',
    uploadedAt: '2026-01-01T00:00:00.000Z',
    readOnly: true,
    storagePath: 'case-real/obj-9',
    health: {
      rows: 2,
      columns: 2,
      completeness: 1,
      duplicates: 0,
      missingFields: 0,
      dateProblems: 0,
      mixedCurrencies: 0,
      checkedAt: '2026-01-01T00:00:00.000Z',
    },
  }

  const withFile = (storagePath: string | null) =>
    useSessionStore.setState({ dataFiles: [{ ...storedFile, storagePath } as never] })

  it('asks for a link to the file that was stored', async () => {
    signInToRealCase()
    withFile('case-real/obj-9')

    const result = await useSessionStore.getState().downloadFile('file-1')

    expect(result).toEqual({
      ok: true,
      url: 'https://example.supabase.co/signed/abc?token=xyz',
    })
    expect(createRemoteFileDownloadUrl).toHaveBeenCalledWith('case-real/obj-9')
  })

  it('says so plainly when the original was never stored', async () => {
    signInToRealCase()
    withFile(null)

    const result = await useSessionStore.getState().downloadFile('file-1')

    expect(result).toEqual({ ok: false, error: 'The original of this file was not stored.' })
    // Nothing to ask for, so nothing is asked.
    expect(createRemoteFileDownloadUrl).not.toHaveBeenCalled()
  })

  it('says so plainly for a sample file', async () => {
    useSessionStore.setState({
      signedIn: true,
      realPerson,
      sampleMode: true,
      cases: SAMPLE_CASES,
      dataFiles: [{ ...storedFile, storagePath: 'case-real/obj-9' } as never],
    })

    const result = await useSessionStore.getState().downloadFile('file-1')

    expect(result).toEqual({
      ok: false,
      error: 'The original of a sample file is not stored.',
    })
  })

  it('passes on a refusal rather than handing over a dead link', async () => {
    signInToRealCase()
    withFile('case-real/obj-9')
    createRemoteFileDownloadUrl.mockResolvedValue({
      ok: false,
      error: 'You do not have permission to add files to this case.',
    })

    const result = await useSessionStore.getState().downloadFile('file-1')

    expect(result).toEqual({
      ok: false,
      error: 'You do not have permission to add files to this case.',
    })
  })
})

describe('recording where the original lives', () => {
  const upload = (storagePath?: string | null) =>
    useSessionStore.getState().addFile('case-real', {
      fileId: 'file-1',
      name: 'work-done.csv',
      kind: 'csv',
      sizeBytes: 2048,
      rowCount: 1,
      rows: [
        {
          id: 'row-1',
          caseId: 'case-real',
          fileId: 'file-1',
          sourceRow: 2,
          values: { customer: 'Acme' },
        },
      ],
      rawRows: [{ customer: 'Acme' }],
      changes: [],
      health: {
        rows: 1,
        columns: 1,
        completeness: 1,
        duplicates: 0,
        missingFields: 0,
        dateProblems: 0,
        mixedCurrencies: 0,
        checkedAt: '2026-01-01T00:00:00.000Z',
      },
      storagePath,
    } as never)

  it('sends the storage path so the file can be found again later', async () => {
    signInToRealCase()

    await upload('case-real/obj-9')

    expect(saveRemoteFile.mock.calls[0][0].storagePath).toBe('case-real/obj-9')
  })

  it('saves the rows when no original was stored', async () => {
    signInToRealCase()

    await upload(null)

    expect(saveRemoteFile.mock.calls[0][0].storagePath).toBeNull()
  })
})
