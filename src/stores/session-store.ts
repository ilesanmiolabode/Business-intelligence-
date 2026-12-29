import { useMemo } from 'react'
import { toast } from 'sonner'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useShallow } from 'zustand/react/shallow'
import type {
  ActionStatus,
  ActivityEntry,
  AuditEvent,
  BusinessCase,
  CaseStage,
  CleaningChange,
  Comment,
  DataFile,
  DataRow,
  DeviceSession,
  Finding,
  Invitation,
  LedgerEntry,
  Notification,
  Person,
  ProposedAction,
  Receipt,
  SavedAsk,
  Scenario,
} from '@/domain/types'
import { SAMPLE_CASES, SAMPLE_PEOPLE, personName, registerRemotePeople } from '@/domain/sample-data'
import {
  PolicyError,
  assertCanApprove,
  assertCanMarkReceived,
} from '@/domain/policy'
import { appendLedgerEntry } from '@/domain/ledger'
import { runFindings, toParsedRows, totalIdentified } from '@/domain/findings'
import type { ScenarioResult } from '@/domain/whatif'
import {
  signOutEverywhereSupabase,
  signOutSupabase,
  supabaseAuthEnabled,
} from '@/lib/auth'
import {
  createCase as createRemoteCaseRow,
  decideRemoteAction,
  listMyCases,
  loadCaseLedger,
  loadCaseWorkspace,
  loadCompanyPeople,
  markRemoteReceived,
  proposeRemoteAction,
  createRemoteFileDownloadUrl,
  recordExport,
  recordLedgerEntry as recordRemoteLedgerEntry,
  saveRemoteFile,
  setRemoteCaseStage,
  undoRemoteCleaningChange,
  verifyCaseLedger,
  type LedgerPayload,
  type LedgerVerdict,
} from '@/lib/data'

/**
 * The working state of the app.
 *
 * In this build the app runs on sample data held in the browser, so the
 * interface can be used end to end without an account. Every money action still
 * goes through the same separation-of-duties checks that the database applies,
 * so the rules are visible and testable here.
 *
 * When a company connects a real backend, these actions become calls to the
 * server; the policy module is shared unchanged.
 */

export interface NewCaseInput {
  name: string
  summary: string
  sector: BusinessCase['sector']
  currency: string
  ownerId: string
}

export interface ActionResult {
  ok: boolean
  error?: string
  code?: PolicyError['code'] | 'locked'
}

interface SessionState {
  /** True once a person is signed in. Sample mode signs in a demo person. */
  signedIn: boolean
  /** The signed-in person. */
  currentPersonId: string | null
  /** True when running on the bundled sample data. */
  sampleMode: boolean
  /** In sample mode, the person whose view is shown. */
  viewingAsId: string | null

  cases: BusinessCase[]
  dataFiles: DataFile[]
  dataRows: DataRow[]
  cleaningChanges: CleaningChange[]
  findings: Finding[]
  actions: ProposedAction[]
  receipts: Receipt[]
  ledger: LedgerEntry[]
  activity: ActivityEntry[]
  comments: Comment[]
  notifications: Notification[]
  audit: AuditEvent[]
  devices: DeviceSession[]
  invitations: Invitation[]
  scenarios: Scenario[]
  savedAsks: SavedAsk[]

  // ---- auth
  signIn: (email: string, password: string) => ActionResult
  signUp: (input: { name: string; email: string; password: string; companyName: string; sector: BusinessCase['sector'] }) => ActionResult
  signOut: () => void
  /** Ends the session because the person stopped using the app. */
  signOutIdle: () => void
  /** Records a report export or print in the audit trail. */
  logExport: (caseId: string, kind: 'csv' | 'print') => void
  /** Set when the session ended because the person was inactive, so the sign-in page can say so. */
  signedOutReason: 'inactivity' | null
  /** Wrong-password attempts per email, so a guesser is locked out. */
  failedAttempts: Record<string, { count: number; lockedUntil: string | null }>
  /** The signed-in person when using a real Supabase account (not sample mode). */
  realPerson: Person | null
  /** Signs in a real account: sets the person and ends sample mode. */
  setRealPerson: (person: Person) => void
  /** Clears the real account (sign-out). Sample mode is untouched. */
  clearRealPerson: () => void
  /** Loads this person's real cases from Supabase, replacing the sample cases. */
  loadRemoteCases: () => Promise<void>
  /** Loads the signed-in company's people, so names resolve on a real case. */
  loadRemotePeople: () => Promise<void>
  /**
   * Loads one real case's workspace: its findings, actions, receipts, files,
   * rows, cleaning changes and comments. Only the case being opened is
   * replaced, so moving between cases never mixes their data.
   */
  loadRemoteCaseWorkspace: (caseId: string) => Promise<void>
  /** Loads one real case's Decision Ledger, oldest first. */
  loadRemoteCaseLedger: (caseId: string) => Promise<void>
  /**
   * Asks the database to check a real case's chain. The browser cannot
   * reproduce the hashes the database writes, so the database answers.
   */
  verifyRemoteLedger: (caseId: string) => Promise<LedgerVerdict | null>
  /** Records a decision in a real case's ledger. */
  recordRemoteLedger: (caseId: string, entry: LedgerPayload) => Promise<ActionResult>
  /** Opens a new case in Supabase, then reloads the list. */
  createRemoteCase: (input: { name: string; summary: string; sector: BusinessCase['sector']; currency: string }) => Promise<ActionResult>
  enterSampleMode: (personId?: string) => void
  leaveSampleMode: () => void
  switchTestUser: (personId: string) => void

  // ---- cases
  createCase: (input: NewCaseInput) => BusinessCase
  setCaseStage: (caseId: string, stage: CaseStage, reason?: string) => Promise<ActionResult>
  handOffCase: (caseId: string, toPersonId: string, note: string) => ActionResult
  addFile: (caseId: string, file: { fileId: string; name: string; kind: 'csv' | 'excel'; sizeBytes: number; rowCount: number; rows: DataRow[]; rawRows: Record<string, string>[]; changes: CleaningChange[]; health: DataFile['health']; storagePath?: string | null }) => Promise<ActionResult>
  undoCleaningChange: (changeId: string) => Promise<ActionResult>
  /**
   * A short-lived link to download one file's original.
   *
   * Returns the link rather than opening it, so a caller can decide what to do
   * with it and so this stays testable.
   */
  downloadFile: (fileId: string) => Promise<ActionResult & { url?: string }>
  runChecks: (caseId: string) => Finding[]

  // ---- findings
  setFindingStatus: (findingId: string, status: Finding['status']) => void

  // ---- actions and money
  proposeAction: (input: { caseId: string; findingId?: string; title: string; detail: string; amount: number; currency: string }) => Promise<ActionResult>
  approveAction: (actionId: string) => Promise<ActionResult>
  rejectAction: (actionId: string, reason: string) => Promise<ActionResult>
  markReceived: (actionId: string, amount: number, evidence: string) => Promise<ActionResult>

  // ---- analysis
  saveScenario: (result: ScenarioResult) => void

  // ---- collaboration
  addComment: (caseId: string, body: string, findingId?: string) => void
  markNotificationsRead: () => void
  invitePerson: (email: string, role: Person['role']) => ActionResult
  /** Redeems an invitation link: works once, then it is spent; an unused link expires after 7 days. */
  acceptInvitation: (token: string) => ActionResult
  signOutEverywhere: () => void
}

const nowIso = () => new Date().toISOString()
const id = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`

/**
 * Sign-in safety limits.
 *
 * Five wrong tries in a row lock the account for a short time, and the tries
 * are logged. This is the browser side of the same rule the database applies.
 */
export const MAX_SIGN_IN_ATTEMPTS = 5
export const SIGN_IN_LOCKOUT_MINUTES = 15
/** The demo password sample people use. Shown on the sign-in page. */
export const DEMO_PASSWORD = 'sample-password'

function currentPerson(state: SessionState): Person | undefined {
  // A real Supabase account is a distinct identity from the sample personas.
  if (state.realPerson && !state.sampleMode) return state.realPerson
  const pid = state.sampleMode ? state.viewingAsId : state.currentPersonId
  if (!pid) return undefined
  return SAMPLE_PEOPLE.find((p) => p.id === pid)
}

/**
 * True when this person works on real company records rather than the samples.
 *
 * Every money action branches on this: the sample path keeps the demo working
 * without an account, and the real path writes through the database, which is
 * what actually enforces the rules.
 */
function isRemote(state: SessionState): boolean {
  return Boolean(state.realPerson) && !state.sampleMode
}

/**
 * Writes a decision to a real case's ledger and refreshes what the screen shows.
 *
 * The ledger entry is written after the change, so the amounts it records are
 * the amounts as they now stand. The amounts come from the database rather than
 * being added up in the browser, because the database is the source of truth.
 */
async function recordRemoteDecision(
  get: () => SessionState,
  caseId: string,
  decision: string,
  evidence: string,
  outcome: string
): Promise<void> {
  await get().loadRemoteCases()
  const fresh = get().cases.find((c) => c.id === caseId)
  await get().recordRemoteLedger(caseId, {
    decision,
    evidence,
    amounts: fresh?.amounts ?? { identified: 0, approved: 0, received: 0 },
    outcome,
  })
  await get().loadRemoteCaseWorkspace(caseId)
  await get().loadRemoteCaseLedger(caseId)
}

/**
 * The short category the database keeps beside a cleaning change.
 *
 * The sentence shown to a person is the detail; this is only a label. It is
 * worked out from the sentence because the health figures are counted from that
 * same wording, so the two cannot disagree.
 */
function cleaningKind(what: string): string {
  const w = what.toLowerCase()
  if (w.includes('repeat')) return 'duplicate'
  if (w.includes('blank')) return 'blank'
  if (w.includes('date')) return 'date'
  return 'clean'
}

function log(
  state: SessionState,
  caseId: string,
  what: string,
  detail?: string
): ActivityEntry {
  const person = currentPerson(state)
  return {
    id: id('act'),
    caseId,
    actorId: person?.id ?? 'system',
    actorName: person?.name ?? 'System',
    what,
    detail,
    at: nowIso(),
  }
}

function auditEvent(state: SessionState, what: string): AuditEvent {
  const person = currentPerson(state)
  return {
    id: id('aud'),
    companyId: 'co-sample',
    actorId: person?.id ?? 'system',
    actorName: person?.name ?? 'System',
    what,
    from: 'web · Lagos, NG',
    at: nowIso(),
    prevHash: '',
    hash: '',
  }
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set, get) => ({
      signedIn: false,
      currentPersonId: null,
      sampleMode: false,
      viewingAsId: null,
      signedOutReason: null,
      failedAttempts: {},
      realPerson: null,

      cases: SAMPLE_CASES,
      dataFiles: [],
      dataRows: [],
      cleaningChanges: [],
      findings: [],
      actions: [],
      receipts: [],
      ledger: [],
      activity: [],
      comments: [],
      notifications: [],
      audit: [],
      devices: [
        {
          id: 'dev-1',
          personId: 'p-ada',
          device: 'This laptop',
          browser: 'Chrome on Windows',
          location: 'Lagos, NG',
          signedInAt: '2026-12-22T08:02:00.000Z',
          lastSeenAt: nowIso(),
          current: true,
        },
        {
          id: 'dev-2',
          personId: 'p-ada',
          device: 'Ada phone',
          browser: 'Safari on iOS',
          location: 'Abuja, NG',
          signedInAt: '2026-12-10T18:20:00.000Z',
          lastSeenAt: '2026-12-11T07:45:00.000Z',
          current: false,
        },
      ],
      invitations: [],
      scenarios: [],
      savedAsks: [],

      // ---------------------------------------------------------------- auth

      signIn: (email, password) => {
        const key = email.trim().toLowerCase()
        if (!key) return { ok: false, error: 'Enter your email address.' }
        if (!password) return { ok: false, error: 'Enter your password.' }

        // A locked account is refused before the password is even looked at.
        const now = Date.now()
        const record = get().failedAttempts[key]
        if (record?.lockedUntil && new Date(record.lockedUntil).getTime() > now) {
          const minutes = Math.ceil((new Date(record.lockedUntil).getTime() - now) / 60000)
          return {
            ok: false,
            error: `Too many tries. This account is locked for ${minutes} more minute${minutes === 1 ? '' : 's'}.`,
            code: 'locked',
          }
        }

        // Demo mode: a sample person signs in with the demo password.
        const person = SAMPLE_PEOPLE.find((p) => p.email.toLowerCase() === key)
        if (!person || password !== DEMO_PASSWORD) {
          // Count the failed try, lock after the limit, and log it.
          const count = (record?.count ?? 0) + 1
          const locked = count >= MAX_SIGN_IN_ATTEMPTS
          const lockedUntil = locked
            ? new Date(now + SIGN_IN_LOCKOUT_MINUTES * 60000).toISOString()
            : null
          set({
            failedAttempts: { ...get().failedAttempts, [key]: { count, lockedUntil } },
            audit: [
              auditEvent(
                get(),
                locked
                  ? 'account locked after repeated failed sign-ins'
                  : 'failed sign-in attempt'
              ),
              ...get().audit,
            ],
          })
          if (locked) {
            return {
              ok: false,
              error: `Too many tries. This account is locked for ${SIGN_IN_LOCKOUT_MINUTES} minutes.`,
              code: 'locked',
            }
          }
          const left = MAX_SIGN_IN_ATTEMPTS - count
          return {
            ok: false,
            error: `That email and password do not match. ${left} ${left === 1 ? 'try' : 'tries'} left before the account locks.`,
          }
        }

        // Success: forget the failed tries and clear any inactivity note.
        const attempts = { ...get().failedAttempts }
        delete attempts[key]
        set({
          failedAttempts: attempts,
          signedIn: true,
          currentPersonId: person.id,
          sampleMode: false,
          viewingAsId: person.id,
          signedOutReason: null,
          audit: [auditEvent(get(), 'signed in'), ...get().audit],
        })
        return { ok: true }
      },

      signUp: ({ name, email, password, companyName, sector }) => {
        if (!name.trim()) return { ok: false, error: 'Enter your full name.' }
        if (!companyName.trim()) return { ok: false, error: 'Enter your company name.' }
        if (!email.includes('@')) return { ok: false, error: 'That does not look like an email address.' }
        if (password.length < 12)
          return {
            ok: false,
            error: 'Use at least 12 characters, with a number and a symbol.',
          }
        // Demo mode: no account is created on a server. The person is signed in
        // as a new Admin so the flow can be walked end to end.
        const person: Person = {
          id: id('p'),
          name: name.trim(),
          email: email.trim(),
          role: 'admin',
          title: 'Company Admin',
          initials: name
            .split(/\s+/)
            .map((p) => p[0])
            .join('')
            .slice(0, 2)
            .toUpperCase(),
        }
        SAMPLE_PEOPLE.push(person)
        set({
          signedIn: true,
          currentPersonId: person.id,
          sampleMode: false,
          viewingAsId: person.id,
          cases: [
            {
              id: id('case'),
              companyId: 'co-sample',
              name: `${companyName.trim()} — first case`,
              summary: 'A new case. Upload a spreadsheet to begin.',
              sector,
              stage: 'draft',
              ownerId: person.id,
              amounts: { identified: 0, approved: 0, received: 0 },
              currency: 'NGN',
              createdAt: nowIso(),
              lastActivityAt: nowIso(),
              isSample: false,
              members: [{ personId: person.id, access: 'approve' }],
            },
            ...get().cases,
          ],
          audit: [auditEvent(get(), 'created the company and an Admin role'), ...get().audit],
        })
        return { ok: true }
      },

      signOut: () => {
        // End the real session too, so it is not restored on the next load.
        if (supabaseAuthEnabled) void signOutSupabase()
        set({ signedIn: false, currentPersonId: null, viewingAsId: null, signedOutReason: null })
      },

      setRealPerson: (person) => {
        set({
          realPerson: person,
          signedIn: true,
          sampleMode: false,
          currentPersonId: person.id,
          viewingAsId: person.id,
          signedOutReason: null,
        })
        // Pull this person's real cases in; until they arrive the list is empty,
        // never the sample cases (which would be misleading for a real account).
        void get().loadRemoteCases()
      },

      clearRealPerson: () => {
        // Forget the real company's people, so the demo path never shows them.
        registerRemotePeople([])
        set({
          realPerson: null,
          signedIn: false,
          currentPersonId: null,
          viewingAsId: null,
          // Restore the sample cases so the demo path is intact after sign-out.
          cases: SAMPLE_CASES,
        })
      },

      loadRemoteCases: async () => {
        if (!get().realPerson) return
        // Names first, so a case that arrives already shows its owner.
        await get().loadRemotePeople()
        const remote = await listMyCases()
        set({ cases: remote })
      },

      loadRemotePeople: async () => {
        const people = await loadCompanyPeople()
        registerRemotePeople(people)
      },

      loadRemoteCaseLedger: async (caseId) => {
        if (!get().realPerson) return
        const entries = await loadCaseLedger(caseId)
        set({
          ledger: [...get().ledger.filter((entry) => entry.caseId !== caseId), ...entries],
        })
      },

      verifyRemoteLedger: async (caseId) => {
        if (!get().realPerson) return null
        return verifyCaseLedger(caseId)
      },

      recordRemoteLedger: async (caseId, entry) => {
        if (!get().realPerson) return { ok: false, error: 'You must be signed in.' }
        const result = await recordRemoteLedgerEntry(caseId, entry)
        if (result.ok) await get().loadRemoteCaseLedger(caseId)
        return result
      },

      loadRemoteCaseWorkspace: async (caseId) => {
        if (!get().realPerson) return
        const workspace = await loadCaseWorkspace(caseId)
        if (!workspace) return

        const state = get()
        // Replace only the items that belong to the case being opened. The
        // cleaning log is keyed by file, so it is replaced by this case's files.
        const fileIds = new Set(workspace.files.map((f) => f.id))
        const withoutCase = <T extends { caseId: string }>(list: T[]) =>
          list.filter((item) => item.caseId !== caseId)

        set({
          findings: [...withoutCase(state.findings), ...workspace.findings],
          actions: [...withoutCase(state.actions), ...workspace.actions],
          receipts: [...withoutCase(state.receipts), ...workspace.receipts],
          dataFiles: [...withoutCase(state.dataFiles), ...workspace.files],
          dataRows: [...withoutCase(state.dataRows), ...workspace.rows],
          cleaningChanges: [
            ...state.cleaningChanges.filter((change) => !fileIds.has(change.fileId)),
            ...workspace.changes,
          ],
          comments: [...withoutCase(state.comments), ...workspace.comments],
        })
      },

      createRemoteCase: async (input) => {
        const result = await createRemoteCaseRow(input)
        if (!result.ok) return result
        await get().loadRemoteCases()
        return { ok: true }
      },

      signOutIdle: () => {
        // End the real session too, exactly as signOut does. Clearing only this
        // local state would leave the Supabase session and refresh token valid,
        // so the next page load would quietly sign the person straight back in
        // and the idle timeout would protect nothing.
        if (supabaseAuthEnabled) void signOutSupabase()
        set({
          signedIn: false,
          currentPersonId: null,
          viewingAsId: null,
          signedOutReason: 'inactivity',
          audit: [auditEvent(get(), 'signed out after inactivity'), ...get().audit],
        })
      },

      logExport: (caseId, kind) => {
        const name = get().cases.find((c) => c.id === caseId)?.name ?? caseId
        // A real session records the export in the database too, so the audit
        // trail is not only this browser's memory. Sample mode has no database
        // to write to, and its own trail is the point of the demo.
        if (!get().sampleMode) {
          void recordExport(caseId, kind).then((recorded) => {
            if (!recorded) {
              toast.error(
                'This export could not be recorded in the audit trail. Please try again.',
              )
            }
          })
        }
        set({
          audit: [
            auditEvent(
              get(),
              `exported the case report ${kind === 'print' ? '(print)' : '(CSV)'}: ${name}`
            ),
            ...get().audit,
          ],
        })
      },

      enterSampleMode: (personId = 'p-ada') => {
        set({
          signedIn: true,
          sampleMode: true,
          viewingAsId: personId,
          currentPersonId: personId,
        })
      },

      leaveSampleMode: () => {
        set({ signedIn: false, sampleMode: false, viewingAsId: null, currentPersonId: null })
      },

      switchTestUser: (personId) => {
        set({ viewingAsId: personId, currentPersonId: personId })
      },

      // ---------------------------------------------------------------- cases

      createCase: (input) => {
        const person = currentPerson(get())
        const newCase: BusinessCase = {
          id: id('case'),
          companyId: 'co-sample',
          name: input.name,
          summary: input.summary,
          sector: input.sector,
          stage: 'draft',
          ownerId: input.ownerId,
          amounts: { identified: 0, approved: 0, received: 0 },
          currency: input.currency,
          createdAt: nowIso(),
          lastActivityAt: nowIso(),
          isSample: false,
          members: person ? [{ personId: person.id, access: 'approve' }] : [],
        }
        set({
          cases: [newCase, ...get().cases],
          activity: [log(get(), newCase.id, 'opened the case', input.summary), ...get().activity],
          audit: [auditEvent(get(), 'created a case'), ...get().audit],
        })
        return newCase
      },

      setCaseStage: async (caseId, stage, reason = '') => {
        const state = get()
        const person = currentPerson(state)

        // A real case records the move and its history in the database, so the
        // stage cannot change without a trace of who did it and why.
        if (isRemote(state)) {
          const result = await setRemoteCaseStage(caseId, stage, reason)
          if (!result.ok) return result
          await get().loadRemoteCases()
          return { ok: true }
        }

        set({
          cases: state.cases.map((c) =>
            c.id === caseId
              ? { ...c, stage, lastActivityAt: nowIso(), waitingOnReason: undefined, waitingOnId: undefined }
              : c
          ),
          activity: [
            log(
              state,
              caseId,
              `moved the case to ${stage.replace(/_/g, ' ')}`,
              reason || `By ${person?.name ?? 'someone'}.`
            ),
            ...state.activity,
          ],
        })
        return { ok: true }
      },

      handOffCase: (caseId, toPersonId, note) => {
        const state = get()
        const person = currentPerson(state)
        const target = SAMPLE_PEOPLE.find((p) => p.id === toPersonId)
        if (!person || !target) return { ok: false, error: 'That person could not be found.' }
        const businessCase = state.cases.find((c) => c.id === caseId)
        if (!businessCase) return { ok: false, error: 'That case could not be found.' }
        set({
          cases: state.cases.map((c) =>
            c.id === caseId
              ? { ...c, waitingOnId: toPersonId, waitingOnReason: note || 'Handed to you.', lastActivityAt: nowIso() }
              : c
          ),
          activity: [
            log(state, caseId, `handed the case to ${target.name}`, note),
            ...state.activity,
          ],
          notifications: [
            {
              id: id('notif'),
              personId: toPersonId,
              caseId,
              kind: 'handoff',
              title: `${person.name} handed you a case`,
              body: note || businessCase.name,
              at: nowIso(),
              read: false,
              channel: 'in_app',
            },
            ...state.notifications,
          ],
        })
        return { ok: true }
      },

      addFile: async (caseId, file) => {
        const state = get()
        const person = currentPerson(state)

        // A real case saves the file, its rows and what cleaning did to them in
        // the database, then reloads so the screen shows what was stored. The
        // browser never sends a company id; the database works it out.
        if (isRemote(state)) {
          const problems =
            file.health.duplicates + file.health.missingFields + file.health.dateProblems
          const result = await saveRemoteFile({
            caseId,
            name: file.name,
            kind: file.kind,
            sizeBytes: file.sizeBytes,
            health: problems > 0 ? 'needs_review' : 'healthy',
            // Rows arrive in file order and sourceRow counts from 2 (the header
            // line is 1), so the original and the cleaned value pair up here.
            rows: file.rows.map((row) => ({
              rowNumber: row.sourceRow,
              raw: file.rawRows[row.sourceRow - 2] ?? {},
              values: row.values,
            })),
            changes: file.changes.map((change) => ({
              kind: cleaningKind(change.what),
              detail: change.what,
            })),
            // Where the original bytes were put, so this file can be
            // downloaded again after a refresh or a new sign-in.
            storagePath: file.storagePath ?? null,
          })
          if (!result.ok) return result
          await get().loadRemoteCaseWorkspace(caseId)
          return { ok: true }
        }

        // The file id comes from the caller, so the file record and the rows it
        // produced always point at each other.
        const fileId = file.fileId
        set({
          dataFiles: [
            {
              id: fileId,
              caseId,
              name: file.name,
              kind: file.kind,
              sizeBytes: file.sizeBytes,
              rowCount: file.rowCount,
              uploadedBy: person?.name ?? 'Someone',
              uploadedAt: nowIso(),
              readOnly: true,
              // A sample file is never sent anywhere, so there is no original
              // to download.
              storagePath: null,
              health: file.health,
            },
            ...state.dataFiles,
          ],
          dataRows: [...state.dataRows, ...file.rows],
          cleaningChanges: [...state.cleaningChanges, ...file.changes],
          activity: [
            log(state, caseId, 'uploaded a file', `${file.name}, ${file.rowCount} rows.`),
            ...state.activity,
          ],
          audit: [auditEvent(state, `uploaded ${file.name}`), ...state.audit],
        })
        return { ok: true }
      },

      downloadFile: async (fileId) => {
        const state = get()
        const file = state.dataFiles.find((f) => f.id === fileId)
        if (!file) return { ok: false, error: 'That file could not be found.' }

        // A sample file only ever lived in the browser, so there is nothing to
        // fetch. Saying so is better than a dead link.
        if (isRemote(state) === false) {
          return { ok: false, error: 'The original of a sample file is not stored.' }
        }

        if (!file.storagePath) {
          return { ok: false, error: 'The original of this file was not stored.' }
        }

        const result = await createRemoteFileDownloadUrl(file.storagePath)
        if (!result.ok || !result.url) {
          return { ok: false, error: result.error ?? 'That file could not be downloaded.' }
        }
        return { ok: true, url: result.url }
      },

      undoCleaningChange: async (changeId) => {
        const state = get()

        if (isRemote(state)) {
          const result = await undoRemoteCleaningChange(changeId)
          if (!result.ok) return result
          // The change knows its file, and the file knows its case.
          const change = state.cleaningChanges.find((c) => c.id === changeId)
          const file = state.dataFiles.find((f) => f.id === change?.fileId)
          if (file) await get().loadRemoteCaseWorkspace(file.caseId)
          return { ok: true }
        }

        set({
          cleaningChanges: get().cleaningChanges.map((c) =>
            c.id === changeId ? { ...c, undone: true } : c
          ),
        })
        return { ok: true }
      },

      runChecks: (caseId) => {
        const state = get()
        const person = currentPerson(state)
        const caseRows = state.dataRows.filter((r) => r.caseId === caseId)
        if (caseRows.length === 0) return []
        const parsed = toParsedRows(caseRows)
        const fileId = caseRows[0].fileId
        const found = runFindings(parsed, {
          caseId,
          fileId,
          detectedBy: person?.name ?? 'Someone',
          detectedAt: nowIso(),
        })

        // Replace earlier open findings for this case; keep checked ones.
        const kept = state.findings.filter(
          (f) => f.caseId !== caseId || f.status !== 'open'
        )
        const identified = found.reduce((sum, f) => sum + f.amount.amount, 0)

        set({
          findings: [...kept, ...found],
          cases: state.cases.map((c) =>
            c.id === caseId
              ? {
                  ...c,
                  amounts: { ...c.amounts, identified },
                  stage: c.stage === 'draft' || c.stage === 'data_ready' ? 'findings' : c.stage,
                  lastActivityAt: nowIso(),
                }
              : c
          ),
          activity: [
            log(state, caseId, 'ran the checks', `${found.length} findings, ${identified.toLocaleString('en-NG')} identified.`),
            ...state.activity,
          ],
        })
        return found
      },

      // ---------------------------------------------------------------- findings

      setFindingStatus: (findingId, status) => {
        const state = get()
        const finding = state.findings.find((f) => f.id === findingId)
        set({ findings: state.findings.map((f) => (f.id === findingId ? { ...f, status } : f)) })
        if (finding) {
          set({
            activity: [
              log(state, finding.caseId, status === 'checked' ? 'marked a finding as checked' : 'set a finding aside', finding.title),
              ...get().activity,
            ],
          })
        }
      },

      // ---------------------------------------------------------------- actions and money

      proposeAction: async ({ caseId, findingId, title, detail, amount, currency }) => {
        const state = get()
        const person = currentPerson(state)
        const businessCase = state.cases.find((c) => c.id === caseId)
        if (!person || !businessCase) return { ok: false, error: 'That case could not be found.' }

        // A real case writes through the database, which decides who may propose.
        if (isRemote(state)) {
          const result = await proposeRemoteAction({ caseId, findingId, title, detail, amount, currency })
          if (!result.ok) return result
          await recordRemoteDecision(
            get,
            caseId,
            `Proposed: ${title}`,
            findingId ? `Finding ${findingId}` : 'No finding linked.',
            'Waiting for approval by someone other than the proposer.'
          )
          return { ok: true }
        }

        // Who must approve: someone with the approve level who is not the
        // proposer. An executive is preferred, because reviewing money at
        // stake is their job; an admin is the fallback.
        const eligible = businessCase.members
          .filter((m) => m.access === 'approve' && m.personId !== person.id)
          .map((m) => SAMPLE_PEOPLE.find((p) => p.id === m.personId))
          .filter((p): p is Person => !!p)
        const approver =
          eligible.find((p) => p.role === 'executive') ?? eligible[0]

        const action: ProposedAction = {
          id: id('act'),
          caseId,
          findingId,
          title,
          detail,
          amount: { amount, currency, asOf: nowIso().slice(0, 10) },
          status: 'proposed',
          proposedBy: person.id,
          proposedAt: nowIso(),
          approverId: approver?.id,
          receiverId: businessCase.members.find((m) => m.access === 'edit')?.personId,
        }

        set({
          actions: [action, ...state.actions],
          cases: state.cases.map((c) =>
            c.id === caseId
              ? {
                  ...c,
                  stage: 'action_proposed',
                  waitingOnId: approver?.id,
                  waitingOnReason: `${person.name} proposed an action and needs your approval.`,
                  lastActivityAt: nowIso(),
                }
              : c
          ),
          activity: [log(state, caseId, 'proposed an action', title), ...state.activity],
        })

        // Record the proposal in the Decision Ledger.
        void appendLedgerEntry(state.ledger, {
          caseId,
          decision: `Proposed: ${title}`,
          decidedBy: person.id,
          decidedAt: nowIso(),
          evidence: findingId ? `Finding ${findingId}` : 'No finding linked.',
          amounts: businessCase.amounts,
          outcome: 'Waiting for approval by someone other than the proposer.',
        }, id('led')).then((entry) => {
          set({ ledger: [...get().ledger, entry] })
        })

        if (approver) {
          set({
            notifications: [
              {
                id: id('notif'),
                personId: approver.id,
                caseId,
                kind: 'approval_waiting',
                title: 'An action is waiting for your approval',
                body: title,
                at: nowIso(),
                read: false,
                channel: 'in_app',
              },
              ...get().notifications,
            ],
          })
        }
        return { ok: true }
      },

      approveAction: async (actionId) => {
        const state = get()
        const person = currentPerson(state)
        const action = state.actions.find((a) => a.id === actionId)
        const businessCase = action ? state.cases.find((c) => c.id === action.caseId) : undefined
        if (!person || !action || !businessCase)
          return { ok: false, error: 'That action could not be found.' }

        // The database refuses a proposer approving their own work, so it gets
        // to answer rather than the browser's copy of the rule.
        if (isRemote(state)) {
          const result = await decideRemoteAction(actionId, 'approved', '')
          if (!result.ok) return result
          await recordRemoteDecision(
            get,
            action.caseId,
            `Approved: ${action.title}`,
            action.findingId ? `Finding ${action.findingId}` : 'Proposal record.',
            'Approved. Money counted only when marked received with evidence.'
          )
          return { ok: true }
        }

        try {
          assertCanApprove(action, person, businessCase.members)
        } catch (e) {
          if (e instanceof PolicyError) return { ok: false, error: e.message, code: e.code }
          throw e
        }

        const approved: MoneyTripleAmounts = {
          identified: businessCase.amounts.identified,
          approved: businessCase.amounts.approved + action.amount.amount,
          received: businessCase.amounts.received,
        }

        set({
          actions: state.actions.map((a) =>
            a.id === actionId
              ? { ...a, status: 'approved' as ActionStatus, approvedBy: person.id, approvedAt: nowIso() }
              : a
          ),
          cases: state.cases.map((c) =>
            c.id === action.caseId
              ? {
                  ...c,
                  amounts: approved,
                  stage: 'approval',
                  waitingOnId: action.receiverId,
                  waitingOnReason: 'Approved. Mark the money received once it lands, with evidence.',
                  lastActivityAt: nowIso(),
                }
              : c
          ),
          activity: [log(state, action.caseId, 'approved an action', action.title), ...state.activity],
          audit: [auditEvent(state, `approved an action: ${action.title}`), ...state.audit],
        })

        const entry = await appendLedgerEntry(state.ledger, {
          caseId: action.caseId,
          decision: `Approved: ${action.title}`,
          decidedBy: person.id,
          decidedAt: nowIso(),
          evidence: action.findingId ? `Finding ${action.findingId}` : 'Proposal record.',
          amounts: approved,
          outcome: 'Approved. Money counted only when marked received with evidence.',
        }, id('led'))
        set({ ledger: [...get().ledger, entry] })
        return { ok: true }
      },

      rejectAction: async (actionId, reason) => {
        const state = get()
        const person = currentPerson(state)
        const action = state.actions.find((a) => a.id === actionId)
        const businessCase = action ? state.cases.find((c) => c.id === action.caseId) : undefined
        if (!person || !action || !businessCase)
          return { ok: false, error: 'That action could not be found.' }
        if (!reason.trim()) return { ok: false, error: 'Give a reason. It is kept in the Decision Ledger.' }

        if (isRemote(state)) {
          const result = await decideRemoteAction(actionId, 'rejected', reason)
          if (!result.ok) return result
          await recordRemoteDecision(
            get,
            action.caseId,
            `Rejected: ${action.title}`,
            reason,
            'Rejected. Nothing was approved and no money was counted.'
          )
          return { ok: true }
        }

        try {
          assertCanApprove(action, person, businessCase.members)
        } catch (e) {
          if (e instanceof PolicyError) return { ok: false, error: e.message, code: e.code }
          throw e
        }

        set({
          actions: state.actions.map((a) =>
            a.id === actionId
              ? { ...a, status: 'rejected' as ActionStatus, approvedBy: person.id, approvedAt: nowIso(), rejectionReason: reason }
              : a
          ),
          cases: state.cases.map((c) =>
            c.id === action.caseId
              ? {
                  ...c,
                  stage: 'findings',
                  waitingOnId: action.proposedBy,
                  waitingOnReason: 'Your action was rejected. Read the reason and decide what to do next.',
                  lastActivityAt: nowIso(),
                }
              : c
          ),
          activity: [log(state, action.caseId, 'rejected an action', `${action.title}. Reason: ${reason}`), ...state.activity],
        })

        const entry = await appendLedgerEntry(state.ledger, {
          caseId: action.caseId,
          decision: `Rejected: ${action.title}`,
          decidedBy: person.id,
          decidedAt: nowIso(),
          evidence: 'Rejection reason recorded with the decision.',
          amounts: businessCase.amounts,
          outcome: `Rejected. Reason: ${reason}`,
        }, id('led'))
        set({ ledger: [...get().ledger, entry] })
        return { ok: true }
      },

      markReceived: async (actionId, amount, evidence) => {
        const state = get()
        const person = currentPerson(state)
        const action = state.actions.find((a) => a.id === actionId)
        const businessCase = action ? state.cases.find((c) => c.id === action.caseId) : undefined
        if (!person || !action || !businessCase)
          return { ok: false, error: 'That action could not be found.' }
        if (!evidence.trim())
          return { ok: false, error: 'Add evidence before marking money received.' }

        // The database refuses the approver confirming their own approval, so
        // it gets to answer rather than the browser's copy of the rule.
        if (isRemote(state)) {
          const result = await markRemoteReceived(actionId, amount, evidence)
          if (!result.ok) return result
          await recordRemoteDecision(
            get,
            action.caseId,
            `Marked received: ${action.title}`,
            evidence,
            `Money received: ${amount.toLocaleString('en-NG')} ${action.amount.currency}.`
          )
          return { ok: true }
        }

        try {
          assertCanMarkReceived(action, person, businessCase.members)
        } catch (e) {
          if (e instanceof PolicyError) return { ok: false, error: e.message, code: e.code }
          throw e
        }

        const receipt: Receipt = {
          id: id('rcp'),
          caseId: action.caseId,
          actionId,
          amount: { amount, currency: action.amount.currency, asOf: nowIso().slice(0, 10) },
          evidence,
          receivedBy: person.id,
          receivedAt: nowIso(),
        }

        const received: MoneyTripleAmounts = {
          identified: businessCase.amounts.identified,
          approved: businessCase.amounts.approved,
          received: businessCase.amounts.received + amount,
        }

        set({
          receipts: [receipt, ...state.receipts],
          actions: state.actions.map((a) =>
            a.id === actionId ? { ...a, status: 'received' as ActionStatus } : a
          ),
          cases: state.cases.map((c) =>
            c.id === action.caseId
              ? {
                  ...c,
                  amounts: received,
                  stage: 'money_received',
                  waitingOnId: undefined,
                  waitingOnReason: undefined,
                  lastActivityAt: nowIso(),
                }
              : c
          ),
          activity: [log(state, action.caseId, 'marked money received', `${amount.toLocaleString('en-NG')} ${action.amount.currency}. Evidence: ${evidence}`), ...state.activity],
          audit: [auditEvent(state, `marked money received on ${action.title}`), ...state.audit],
        })

        const entry = await appendLedgerEntry(state.ledger, {
          caseId: action.caseId,
          decision: `Marked received: ${action.title}`,
          decidedBy: person.id,
          decidedAt: nowIso(),
          evidence,
          amounts: received,
          outcome: `Money received: ${amount.toLocaleString('en-NG')} ${action.amount.currency}.`,
        }, id('led'))
        set({ ledger: [...get().ledger, entry] })
        return { ok: true }
      },

      // ---------------------------------------------------------------- analysis

      saveScenario: (result) => {
        set({ scenarios: [result.scenario, ...get().scenarios] })
      },

      // ---------------------------------------------------------------- collaboration

      addComment: (caseId, body, findingId) => {
        const state = get()
        const person = currentPerson(state)
        if (!person || !body.trim()) return
        const mentions = Array.from(body.matchAll(/@(\w+)/g)).map((m) => m[1])
        set({
          comments: [
            {
              id: id('cm'),
              caseId,
              findingId,
              authorId: person.id,
              authorName: person.name,
              body: body.trim(),
              mentions,
              at: nowIso(),
            },
            ...state.comments,
          ],
          activity: [log(state, caseId, 'left a comment', body.trim()), ...state.activity],
        })
      },

      markNotificationsRead: () => {
        set({ notifications: get().notifications.map((n) => ({ ...n, read: true })) })
      },

      invitePerson: (email, role) => {
        const state = get()
        const person = currentPerson(state)
        if (!person || person.role !== 'admin')
          return { ok: false, error: 'Only an admin can invite people.' }
        if (!email.includes('@')) return { ok: false, error: 'That does not look like an email address.' }
        const invitation: Invitation = {
          id: id('inv'),
          companyId: 'co-sample',
          email: email.trim(),
          role,
          token: id('tok'),
          createdAt: nowIso(),
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
          used: false,
          invitedBy: person.id,
        }
        set({
          invitations: [invitation, ...state.invitations],
          audit: [auditEvent(state, `invited ${email}`), ...state.audit],
        })
        return { ok: true }
      },

      acceptInvitation: (token) => {
        const state = get()
        const invitation = state.invitations.find((i) => i.token === token)
        if (!invitation) {
          return { ok: false, error: 'This invitation link is not valid.' }
        }
        if (invitation.used) {
          return {
            ok: false,
            error: 'This invitation has already been used. Ask for a new one.',
          }
        }
        if (new Date(invitation.expiresAt).getTime() < Date.now()) {
          return {
            ok: false,
            error: 'This invitation link has expired. Ask for a new one.',
          }
        }

        // Accept: create the person, mark the invitation spent, and sign them in.
        const name = invitation.email
          .split('@')[0]
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase())
        const person: Person = {
          id: id('p'),
          name,
          email: invitation.email,
          role: invitation.role,
          title:
            invitation.role === 'admin'
              ? 'Company Admin'
              : invitation.role === 'executive'
                ? 'Executive'
                : invitation.role === 'analyst'
                  ? 'Analyst'
                  : 'Department user',
          initials: name
            .split(/\s+/)
            .map((p) => p[0])
            .join('')
            .slice(0, 2)
            .toUpperCase(),
        }
        SAMPLE_PEOPLE.push(person)
        set({
          invitations: state.invitations.map((i) =>
            i.id === invitation.id ? { ...i, used: true } : i
          ),
          signedIn: true,
          currentPersonId: person.id,
          sampleMode: false,
          viewingAsId: person.id,
          audit: [
            auditEvent(state, `accepted an invitation for ${invitation.email}`),
            ...state.audit,
          ],
        })
        return { ok: true }
      },

      signOutEverywhere: () => {
        // End every session for a real account, on all devices.
        if (supabaseAuthEnabled) void signOutEverywhereSupabase()
        const state = get()
        set({
          devices: state.devices.map((d) => ({ ...d, current: false })),
          signedIn: false,
          currentPersonId: null,
          viewingAsId: null,
          realPerson: null,
        })
      },
    }),
    {
      name: 'decision-layer-session',
      /**
       * A stored value that is missing or corrupt must never wipe the working
       * data. We merge only the keys that are actually present, so the sample
       * cases survive a partial or hand-edited payload.
       */
      merge: (persisted, current) => {
        const stored = (persisted ?? {}) as Partial<SessionState>
        const defined = Object.fromEntries(
          Object.entries(stored).filter(([, value]) => value !== undefined)
        ) as Partial<SessionState>
        const merged = { ...current, ...defined }
        // The three sample cases are the floor: they are always available.
        if (!Array.isArray(merged.cases) || merged.cases.length === 0) {
          merged.cases = current.cases
        }
        return merged
      },
      // Persist only the working data, never the theme or language choice.
      partialize: (s) => ({
        signedIn: s.signedIn,
        currentPersonId: s.currentPersonId,
        sampleMode: s.sampleMode,
        viewingAsId: s.viewingAsId,
        // A lock-out must survive a page reload, or the limit is meaningless.
        failedAttempts: s.failedAttempts,
        cases: s.cases,
        dataFiles: s.dataFiles,
        dataRows: s.dataRows,
        cleaningChanges: s.cleaningChanges,
        findings: s.findings,
        actions: s.actions,
        receipts: s.receipts,
        ledger: s.ledger,
        activity: s.activity,
        comments: s.comments,
        notifications: s.notifications,
        audit: s.audit,
        devices: s.devices,
        invitations: s.invitations,
        scenarios: s.scenarios,
        savedAsks: s.savedAsks,
      }),
    }
  )
)

type MoneyTripleAmounts = { identified: number; approved: number; received: number }

/**
 * Read one case's items out of a list.
 *
 * Filtering inside a store selector returns a new array on every call, which
 * makes React re-render forever. This reads the list once and filters it in a
 * memo, so the snapshot stays stable.
 */
export function useCaseItems<T extends { caseId: string }>(
  select: (s: SessionState) => T[],
  caseId: string
): T[] {
  const items = useSessionStore(useShallow(select))
  return useMemo(() => items.filter((i) => i.caseId === caseId), [items, caseId])
}

/** The person whose view is currently shown. */
export function useCurrentPerson(): Person | undefined {
  return useSessionStore((s) => {
    if (s.realPerson && !s.sampleMode) return s.realPerson
    const pid = s.sampleMode ? s.viewingAsId : s.currentPersonId
    if (!pid) return undefined
    return SAMPLE_PEOPLE.find((p) => p.id === pid)
  })
}

/** Cases this person can see. */
export function useVisibleCases(): BusinessCase[] {
  const [cases, sampleMode, viewingAsId, currentPersonId] = useSessionStore(
    useShallow((s) => [
      s.cases,
      s.sampleMode,
      s.viewingAsId,
      s.currentPersonId,
    ])
  )
  const pid = sampleMode ? viewingAsId : currentPersonId
  return cases.filter((c) =>
    c.members.some((m) => m.personId === pid && m.access !== 'none')
  )
}

export { personName, totalIdentified }
