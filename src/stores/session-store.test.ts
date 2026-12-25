import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SAMPLE_CASES, SAMPLE_PEOPLE } from '@/domain/sample-data'

/**
 * Which path a money action takes.
 *
 * The store has two ways to record an action: the sample path, which writes to
 * the browser's own copy of the data, and the real path, which asks the
 * database. They must not be mixed up. If the store took the sample path for a
 * real case, the screen would show an action that was never saved anywhere —
 * the person would believe money was in motion when it was not. If it took the
 * real path for a sample case, the demo would try to write to a database it has
 * no business writing to.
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
}))

vi.mock('@/lib/data', () => ({
  createCase,
  decideRemoteAction,
  listMyCases,
  loadCaseLedger,
  loadCaseWorkspace,
  loadCompanyPeople,
  markRemoteReceived,
  proposeRemoteAction,
  recordLedgerEntry,
  setRemoteCaseStage,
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
