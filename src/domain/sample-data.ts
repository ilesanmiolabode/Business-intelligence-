import type {
  ActivityEntry,
  AuditEvent,
  BusinessCase,
  Comment,
  Company,
  Invitation,
  Person,
  PublicFigure,
} from './types'

/**
 * Sample data for demo mode.
 *
 * Every person, company and figure here is a demo. Nothing is a real customer.
 * The public-report figures are quoted from published company reports and are
 * labelled as such everywhere they appear: they are warning signs, not proof.
 *
 * Sample mode never mixes with real company information and never writes to a
 * real company workspace.
 */

export const SAMPLE_COMPANY: Company = {
  id: 'co-sample',
  name: 'Sample Holdings Ltd',
  sector: 'technology_services',
  country: 'Nigeria',
  currency: 'NGN',
  isSample: true,
}

// ---------------------------------------------------------------- people

export const SAMPLE_PEOPLE: Person[] = [
  {
    id: 'p-ada',
    name: 'Ada Okafor',
    email: 'ada@sample.example',
    role: 'admin',
    title: 'Head of Finance Systems',
    initials: 'AO',
    isSample: true,
  },
  {
    id: 'p-tunde',
    name: 'Tunde Balogun',
    email: 'tunde@sample.example',
    role: 'analyst',
    title: 'Revenue Analyst',
    initials: 'TB',
    isSample: true,
  },
  {
    id: 'p-ngozi',
    name: 'Ngozi Eze',
    email: 'ngozi@sample.example',
    role: 'executive',
    title: 'Chief Financial Officer',
    initials: 'NE',
    isSample: true,
  },
  {
    id: 'p-emeka',
    name: 'Emeka Nwosu',
    email: 'emeka@sample.example',
    role: 'department_user',
    title: 'Billing Lead',
    initials: 'EN',
    team: 'Billing',
    isSample: true,
  },
  {
    id: 'p-bisi',
    name: 'Bisi Adeyemi',
    email: 'bisi@sample.example',
    role: 'analyst',
    title: 'Senior Analyst, Equipment',
    initials: 'BA',
    isSample: true,
  },
  {
    id: 'p-yusuf',
    name: 'Yusuf Bello',
    email: 'yusuf@sample.example',
    role: 'executive',
    title: 'Managing Director',
    initials: 'YB',
    isSample: true,
  },
  {
    id: 'p-chika',
    name: 'Chika Obi',
    email: 'chika@sample.example',
    role: 'department_user',
    title: 'Credit Control Officer',
    initials: 'CO',
    team: 'Credit control',
    isSample: true,
  },
  {
    id: 'p-dayo',
    name: 'Dayo Salami',
    email: 'dayo@sample.example',
    role: 'department_user',
    title: 'Sales Manager',
    initials: 'DS',
    team: 'Sales',
    isSample: true,
  },
  {
    id: 'p-femi',
    name: 'Femi Adebayo',
    email: 'femi@sample.example',
    role: 'department_user',
    title: 'Collections Officer',
    initials: 'FA',
    team: 'Collections',
    isSample: true,
  },
]

/**
 * People from the real database, so a real case's owner, members and activity
 * actors show a name instead of a blank.
 *
 * Sample people and real people are separate identities and never mix: a real
 * person's id is a database uuid, a sample person's is a demo id, so the two
 * lists cannot collide. The sample list is consulted first because the demo
 * path is the default, and the real list is added to only when a company
 * connects Supabase.
 */
const REMOTE_PEOPLE: Person[] = []

/** Adds the signed-in company's people to the name lookup. Replaces the last set. */
export function registerRemotePeople(people: Person[]): void {
  REMOTE_PEOPLE.length = 0
  for (const person of people) REMOTE_PEOPLE.push(person)
}

/** True when a real company's people have been loaded. */
export function hasRemotePeople(): boolean {
  return REMOTE_PEOPLE.length > 0
}

export function personById(id: string): Person | undefined {
  return SAMPLE_PEOPLE.find((p) => p.id === id) ?? REMOTE_PEOPLE.find((p) => p.id === id)
}

export function personName(id: string): string {
  return personById(id)?.name ?? 'Unknown person'
}

// ---------------------------------------------------------------- public figures

const SAMPLE_LABEL = 'SAMPLE: based on public company reports, not verified findings.'

export const SAMPLE_FIGURE_LABEL = SAMPLE_LABEL

const case1Figures: PublicFigure[] = [
  {
    id: 'c1-rev',
    label: 'Revenue',
    earlier: 46.4,
    later: 65.6,
    currency: 'NGN',
    unit: 'billions',
    asOfEarlier: '2024-12-31',
    asOfLater: '2025-12-31',
    note: 'Up 41%.',
  },
  {
    id: 'c1-unbilled',
    label: 'Work done but not yet billed',
    earlier: 1.6,
    later: 11.6,
    currency: 'NGN',
    unit: 'billions',
    asOfEarlier: '2024-12-31',
    asOfLater: '2025-12-31',
    note: 'Grew more than sevenfold in a year.',
  },
  {
    id: 'c1-owe',
    label: 'Money customers owe us',
    earlier: 5.4,
    later: 8.3,
    currency: 'NGN',
    unit: 'billions',
    asOfEarlier: '2024-12-31',
    asOfLater: '2025-12-31',
  },
  {
    id: 'c1-cash',
    label: 'Cash from operations',
    earlier: 5.805,
    later: -2.168,
    currency: 'NGN',
    unit: 'billions',
    asOfEarlier: '2024-12-31',
    asOfLater: '2025-12-31',
    note: 'Turned negative.',
  },
  {
    id: 'c1-div',
    label: 'Proposed dividend',
    earlier: 0,
    later: 1.767,
    currency: 'NGN',
    unit: 'billions',
    asOfEarlier: '2024-12-31',
    asOfLater: '2025-12-31',
    note: 'Proposed, not paid.',
  },
]

const case2Figures: PublicFigure[] = [
  {
    id: 'c2-rev',
    label: 'Revenue',
    earlier: 13.53,
    later: 8.36,
    currency: 'NGN',
    unit: 'billions',
    asOfEarlier: '2024-12-31',
    asOfLater: '2025-12-31',
    note: 'Down 38.4%.',
  },
  {
    id: 'c2-owe',
    label: 'Money customers owe us',
    earlier: 0.904,
    later: 11.49,
    currency: 'NGN',
    unit: 'billions',
    asOfEarlier: '2024-12-31',
    asOfLater: '2025-12-31',
    note: 'More than a year of sales.',
  },
  {
    id: 'c2-borrow',
    label: 'Borrowings',
    earlier: 5.58,
    later: 12.017,
    currency: 'NGN',
    unit: 'billions',
    asOfEarlier: '2024-12-31',
    asOfLater: '2025-12-31',
    note: 'Up 115%.',
  },
  {
    id: 'c2-cash',
    label: 'Cash',
    earlier: 4.04,
    later: 1.05,
    currency: 'NGN',
    unit: 'billions',
    asOfEarlier: '2024-12-31',
    asOfLater: '2025-12-31',
    note: 'Down 74%.',
  },
]

const case3Figures: PublicFigure[] = [
  {
    id: 'c3-owe',
    label: 'Money customers owe us',
    earlier: 298.39,
    later: 468.39,
    currency: 'NGN',
    unit: 'billions',
    asOfEarlier: '2024-12-31',
    asOfLater: '2025-12-31',
    note: 'Mostly linked to one government buyer.',
  },
  {
    id: 'c3-provision',
    label: 'Money we may not get back',
    earlier: 15.47,
    later: 23.16,
    currency: 'NGN',
    unit: 'billions',
    asOfEarlier: '2024-12-31',
    asOfLater: '2025-12-31',
    note: 'Reported as provisions.',
  },
]

// ---------------------------------------------------------------- cases

/**
 * Sample cases carry zero in all three money columns. Public-report figures
 * are warning signs, not findings, so they are never counted as money we may
 * be losing. Upload your own spreadsheet to run the checks.
 */
export const SAMPLE_CASES: BusinessCase[] = [
  {
    id: 'case-1',
    companyId: SAMPLE_COMPANY.id,
    name: 'Work done but not yet billed',
    summary:
      'A technology services company. Work finished but no invoice behind it yet. We would check which completed work is ready for an invoice.',
    sector: 'technology_services',
    stage: 'findings',
    ownerId: 'p-tunde',
    waitingOnId: 'p-tunde',
    waitingOnReason: 'Check the delivery records against the invoices.',
    amounts: { identified: 0, approved: 0, received: 0 },
    currency: 'NGN',
    createdAt: '2026-11-18T09:12:00.000Z',
    lastActivityAt: '2026-12-22T14:05:00.000Z',
    isSample: true,
    publicFigures: case1Figures,
    members: [
      { personId: 'p-ada', access: 'approve' },
      { personId: 'p-tunde', access: 'edit' },
      { personId: 'p-ngozi', access: 'approve' },
      { personId: 'p-emeka', access: 'edit', team: 'Billing' },
    ],
  },
  {
    id: 'case-2',
    companyId: SAMPLE_COMPANY.id,
    name: 'Customers owe more than a year of sales',
    summary:
      'A vehicles and equipment company. Money customers owe grew past a year of sales. We would match balances to invoices and payments.',
    sector: 'vehicles_and_equipment',
    stage: 'data_ready',
    ownerId: 'p-bisi',
    waitingOnId: 'p-bisi',
    waitingOnReason: 'Request the original filing, then match balances to records.',
    amounts: { identified: 0, approved: 0, received: 0 },
    currency: 'NGN',
    createdAt: '2026-11-26T11:40:00.000Z',
    lastActivityAt: '2026-12-21T08:30:00.000Z',
    isSample: true,
    publicFigures: case2Figures,
    members: [
      { personId: 'p-ada', access: 'approve' },
      { personId: 'p-bisi', access: 'edit' },
      { personId: 'p-yusuf', access: 'approve' },
      { personId: 'p-chika', access: 'edit', team: 'Credit control' },
      { personId: 'p-dayo', access: 'comment', team: 'Sales' },
    ],
  },
  {
    id: 'case-3',
    companyId: SAMPLE_COMPANY.id,
    name: 'One large customer pays slowly',
    summary:
      'A power company. Most of what customers owe is linked to one government buyer. We would check payment timing and evidence.',
    sector: 'power',
    stage: 'draft',
    ownerId: 'p-tunde',
    waitingOnId: 'p-tunde',
    waitingOnReason: 'Gather payment timing evidence before testing any assumption.',
    amounts: { identified: 0, approved: 0, received: 0 },
    currency: 'NGN',
    createdAt: '2026-12-02T07:55:00.000Z',
    lastActivityAt: '2026-12-19T16:20:00.000Z',
    isSample: true,
    publicFigures: case3Figures,
    members: [
      { personId: 'p-ada', access: 'approve' },
      { personId: 'p-tunde', access: 'edit' },
      { personId: 'p-ngozi', access: 'approve' },
      { personId: 'p-femi', access: 'edit', team: 'Collections' },
    ],
  },
]

export function caseById(id: string): BusinessCase | undefined {
  return SAMPLE_CASES.find((c) => c.id === id)
}

// ---------------------------------------------------------------- activity

export const SAMPLE_ACTIVITY: ActivityEntry[] = [
  {
    id: 'a1',
    caseId: 'case-1',
    actorId: 'p-tunde',
    actorName: 'Tunde Balogun',
    what: 'opened the case',
    detail: 'Work done but not yet billed, at a technology services company.',
    at: '2026-11-18T09:12:00.000Z',
  },
  {
    id: 'a2',
    caseId: 'case-1',
    actorId: 'p-ada',
    actorName: 'Ada Okafor',
    what: 'gave Emeka Nwosu access',
    detail: 'Edit, on the Billing team.',
    at: '2026-11-18T09:40:00.000Z',
  },
  {
    id: 'a3',
    caseId: 'case-1',
    actorId: 'p-tunde',
    actorName: 'Tunde Balogun',
    what: 'moved the case to Findings',
    detail: 'Public-report figures noted as warning signs, not findings.',
    at: '2026-12-22T14:05:00.000Z',
  },
  {
    id: 'a4',
    caseId: 'case-2',
    actorId: 'p-bisi',
    actorName: 'Bisi Adeyemi',
    what: 'opened the case',
    detail: 'Customers owe more than a year of sales, vehicles and equipment.',
    at: '2026-11-26T11:40:00.000Z',
  },
  {
    id: 'a5',
    caseId: 'case-2',
    actorId: 'p-ada',
    actorName: 'Ada Okafor',
    what: 'gave Dayo Salami access',
    detail: 'Comment, on the Sales team.',
    at: '2026-11-27T10:15:00.000Z',
  },
  {
    id: 'a6',
    caseId: 'case-2',
    actorId: 'p-bisi',
    actorName: 'Bisi Adeyemi',
    what: 'moved the case to Data ready',
    detail: 'Waiting on the original filing.',
    at: '2026-12-21T08:30:00.000Z',
  },
  {
    id: 'a7',
    caseId: 'case-3',
    actorId: 'p-tunde',
    actorName: 'Tunde Balogun',
    what: 'opened the case',
    detail: 'One large customer pays slowly, power.',
    at: '2026-12-02T07:55:00.000Z',
  },
  {
    id: 'a8',
    caseId: 'case-3',
    actorId: 'p-ngozi',
    actorName: 'Ngozi Eze',
    what: 'asked a question',
    detail: 'Are the balances mostly linked to one buyer?',
    at: '2026-12-19T16:20:00.000Z',
  },
]

export const SAMPLE_COMMENTS: Comment[] = [
  {
    id: 'cm1',
    caseId: 'case-1',
    authorId: 'p-emeka',
    authorName: 'Emeka Nwosu',
    body: 'Billing can pull the delivery notes for the two largest accounts this week.',
    mentions: ['p-tunde'],
    at: '2026-12-22T15:10:00.000Z',
  },
  {
    id: 'cm2',
    caseId: 'case-2',
    authorId: 'p-chika',
    authorName: 'Chika Obi',
    body: 'Credit control needs the original filing before we can match balances.',
    mentions: [],
    at: '2026-12-21T09:05:00.000Z',
  },
]

// ---------------------------------------------------------------- audit + devices

export const SAMPLE_AUDIT: AuditEvent[] = [
  {
    id: 'au1',
    companyId: SAMPLE_COMPANY.id,
    actorId: 'p-ada',
    actorName: 'Ada Okafor',
    what: 'signed in',
    from: 'web · Lagos, NG',
    at: '2026-12-22T08:02:00.000Z',
    prevHash: '',
    hash: '',
  },
  {
    id: 'au2',
    companyId: SAMPLE_COMPANY.id,
    actorId: 'p-ada',
    actorName: 'Ada Okafor',
    what: 'gave Emeka Nwosu access to a case',
    from: 'web · Lagos, NG',
    at: '2026-11-18T09:40:00.000Z',
    prevHash: '',
    hash: '',
  },
  {
    id: 'au3',
    companyId: SAMPLE_COMPANY.id,
    actorId: 'p-tunde',
    actorName: 'Tunde Balogun',
    what: 'uploaded a file',
    from: 'web · Ibadan, NG',
    at: '2026-12-22T13:58:00.000Z',
    prevHash: '',
    hash: '',
  },
]

export const SAMPLE_INVITATIONS: Invitation[] = [
  {
    id: 'inv1',
    companyId: SAMPLE_COMPANY.id,
    email: 'new.analyst@sample.example',
    role: 'analyst',
    token: 'sample-token-8f2c',
    createdAt: '2026-12-20T10:00:00.000Z',
    expiresAt: '2026-12-27T10:00:00.000Z',
    used: false,
    invitedBy: 'p-ada',
  },
]

// ---------------------------------------------------------------- sample spreadsheet

/**
 * A small spreadsheet that ships with the app so the checks can be seen
 * working. It is labelled Sample everywhere it appears. Loading it runs the
 * real cleaning steps and the real rule engine — no figure is estimated.
 */
export const SAMPLE_SPREADSHEET_CSV = `customer,contract_id,work_date,service,delivered_value,invoiced_amount,invoice_date,due_date,paid,discount_pct,discount_approved,agreed_minimum,monthly_fee_charged,currency,team
Northwind Logistics,NL-4471,2026-09-04,Managed network rollout,18400000,0,,,no,0,no,0,0,NGN,Billing
Northwind Logistics,NL-4471,2026-09-18,Site survey and design,6200000,6200000,2026-10-02,2026-11-01,no,0,no,0,0,NGN,Billing
Harbourline Ports,HP-2210,2026-08-11,Equipment maintenance,24500000,19800000,2026-09-05,2026-10-05,no,0,no,0,0,NGN,Billing
Harbourline Ports,HP-2210,2026-10-22,Spare parts fitting,9100000,9100000,2026-11-14,2026-12-14,no,0,no,0,0,NGN,Billing
Cedar & Vine Retail,CV-8890,2026-07-30,Point of sale support,4300000,4300000,2026-08-20,2026-09-19,yes,0,no,0,0,NGN,Billing
Cedar & Vine Retail,CV-8890,2026-09-12,Stock count automation,7700000,5390000,2026-10-30,2026-11-29,no,30,yes,0,0,NGN,Sales
Meridian Health Group,MH-3312,2026-06-15,Records digitisation,31200000,31200000,2026-07-10,2026-08-09,yes,0,no,0,0,NGN,Billing
Meridian Health Group,MH-3312,2026-11-03,Records digitisation,28900000,0,,,no,0,no,0,0,NGN,Billing
Kestrel Freight,KF-5501,2026-08-25,Fleet tracking rollout,15600000,15600000,2026-09-28,2026-10-28,no,0,no,0,0,NGN,Credit control
Kestrel Freight,KF-5501,2026-10-09,Driver training,3400000,3400000,2026-11-20,2026-12-20,no,15,no,0,0,NGN,Sales
Atlas Water Board,AW-7702,2026-05-19,Meter reading platform,41000000,41000000,2026-06-18,2026-07-18,yes,0,no,2500000,1800000,NGN,Credit control
Atlas Water Board,AW-7702,2026-09-27,Meter reading platform,41000000,41000000,2026-10-27,2026-11-26,no,0,no,2500000,1800000,NGN,Credit control
Pinegrove Schools,PS-1188,2026-10-14,Network refresh,8800000,0,,,no,0,no,0,0,NGN,Billing
Pinegrove Schools,PS-1188,2026-11-28,Network refresh,5200000,5200000,2026-12-18,2027-01-17,no,0,no,0,0,NGN,Billing
Silverline Media,SM-6640,2026-04-08,Streaming support,12300000,12300000,2026-05-08,2026-06-07,yes,0,no,0,0,NGN,Billing
Silverline Media,SM-6640,2026-12-01,Broadcast support,9600000,7680000,2026-12-20,2027-01-19,no,20,no,0,0,NGN,Sales
`
