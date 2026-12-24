/**
 * Plain-language rules.
 *
 * We write for a busy finance manager, not an engineer. Sentences stay under
 * 20 words. Jargon is replaced everywhere it appears.
 */

export interface GlossaryEntry {
  /** The word we use on screen. */
  term: string
  /** What it means, in one short sentence. */
  meaning: string
  /** The words we never show, and what we say instead. */
  insteadOf?: string[]
}

export const GLOSSARY: GlossaryEntry[] = [
  {
    term: 'Money we may be losing',
    meaning: 'Money the checks suggest is missing. Nobody has confirmed it yet.',
    insteadOf: ['Revenue leakage', 'Leakage'],
  },
  {
    term: 'Money customers owe us',
    meaning: 'What customers have not paid yet for work already done.',
    insteadOf: ['Receivables', 'Trade receivables', 'Debtors'],
  },
  {
    term: 'Work done but not yet billed',
    meaning: 'Work we finished that has no invoice behind it yet.',
    insteadOf: ['Contract assets', 'Accrued revenue', 'Unbilled revenue'],
  },
  {
    term: 'Money we may not get back',
    meaning: 'Money owed that might never arrive.',
    insteadOf: ['Provisions', 'ECL', 'Expected credit loss', 'Impairment'],
  },
  {
    term: 'Matching records',
    meaning: 'Checking that two records describe the same thing and agree.',
    insteadOf: ['Reconciliation', 'Reconcile'],
  },
  {
    term: 'Something unusual',
    meaning: 'A number that does not fit the pattern around it.',
    insteadOf: ['Anomaly', 'Outlier', 'Exception'],
  },
  {
    term: 'Decision Ledger',
    meaning: 'The permanent record of every decision made on a case.',
    insteadOf: ['Ledger', 'Audit ledger'],
  },
  {
    term: 'Recover the money',
    meaning: 'Take the steps that bring the missing money back.',
    insteadOf: ['Remediation', 'Remediate', 'Recovery action'],
  },
  {
    term: 'Company',
    meaning: 'Your organisation. Your information stays inside it.',
    insteadOf: ['Entity', 'Tenant', 'Organisation record'],
  },
  {
    term: 'Case',
    meaning: 'One piece of work, from first question to money received.',
  },
  {
    term: 'Finding',
    meaning: 'Something the checks noticed that a person should look at.',
  },
  {
    term: 'Evidence',
    meaning: 'The original rows a figure was worked out from.',
  },
  {
    term: 'Identified',
    meaning: 'Our checks suggest this money may be missing. Nobody has approved it.',
  },
  {
    term: 'Approved',
    meaning: 'A person with the right to approve has signed it off. The money has not arrived.',
  },
  {
    term: 'Received',
    meaning: 'Money that actually landed, confirmed with evidence by the right person.',
  },
  {
    term: 'What-if test',
    meaning: 'A labelled estimate that changes one assumption. Never a result.',
    insteadOf: ['Scenario analysis', 'Sensitivity analysis'],
  },
  {
    term: 'Second step',
    meaning: 'A code from your authenticator app, asked for after your password.',
    insteadOf: ['TOTP', 'MFA', '2FA', 'Two-factor authentication'],
  },
]

/** Words that must never reach the screen, mapped to what we say instead. */
export const BANNED_TERMS: Record<string, string> = {
  'revenue leakage': 'money we may be losing',
  leakage: 'money we may be losing',
  receivables: 'money customers owe us',
  'contract assets': 'work done but not yet billed',
  'unbilled revenue': 'work done but not yet billed',
  provisions: 'money we may not get back',
  ecl: 'money we may not get back',
  reconciliation: 'matching records',
  anomaly: 'something unusual',
  remediation: 'recover the money',
  tenant: 'company',
  entity: 'company',
  rls: '',
  rbac: '',
}

/** Replace a banned term with the plain one. Used by tests to keep copy clean. */
export function toPlainLanguage(text: string): string {
  let out = text
  for (const [banned, plain] of Object.entries(BANNED_TERMS)) {
    const re = new RegExp(`\\b${banned.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi')
    out = out.replace(re, plain)
  }
  return out.replace(/\s{2,}/g, ' ').trim()
}

/** True when the text still contains a word we do not show. */
export function containsJargon(text: string): string[] {
  const lower = text.toLowerCase()
  return Object.keys(BANNED_TERMS)
    .filter((banned) => BANNED_TERMS[banned] !== '')
    .filter((banned) => new RegExp(`\\b${banned}\\b`, 'i').test(lower))
}

/**
 * Split a sentence so it stays short. We show the whole sentence but keep the
 * rule checkable: every string in the app should be readable aloud in one go.
 */
export function sentenceLength(text: string): number {
  return text
    .split(/[.!?]\s+/)
    .filter(Boolean)
    .map((s) => s.split(/\s+/).filter(Boolean).length)
    .reduce((a, b) => Math.max(a, b), 0)
}
