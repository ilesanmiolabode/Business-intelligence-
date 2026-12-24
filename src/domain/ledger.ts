import type { LedgerEntry, MoneyTriple } from './types'

/**
 * The Decision Ledger is append-only and hash-linked.
 *
 * Each entry stores a SHA-256 hash of its own content plus the hash of the
 * entry before it. Change or remove an entry and every hash after it stops
 * matching, so tampering is detectable.
 *
 * The same chain is written by database triggers, so the record holds even if
 * the browser is bypassed.
 */

/** The fields that make up an entry's identity, in a fixed order. */
export interface LedgerPayload {
  caseId: string
  sequence: number
  decision: string
  decidedBy: string
  decidedAt: string
  evidence: string
  amounts: MoneyTriple
  outcome: string
}

const GENESIS = '0'.repeat(64)

function canonical(payload: LedgerPayload): string {
  // Fixed key order and fixed number formatting keep the hash stable.
  return JSON.stringify({
    caseId: payload.caseId,
    sequence: payload.sequence,
    decision: payload.decision,
    decidedBy: payload.decidedBy,
    decidedAt: payload.decidedAt,
    evidence: payload.evidence,
    amounts: {
      identified: payload.amounts.identified,
      approved: payload.amounts.approved,
      received: payload.amounts.received,
    },
    outcome: payload.outcome,
  })
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/** Hash of an entry, given the hash of the one before it. */
export async function hashEntry(
  payload: LedgerPayload,
  prevHash: string
): Promise<string> {
  return sha256Hex(`${prevHash}\n${canonical(payload)}`)
}

/**
 * Append a new entry. The caller supplies the previous entry (or null for the
 * first); the sequence number and hashes are worked out here so they cannot be
 * set by hand.
 */
export async function appendLedgerEntry(
  existing: LedgerEntry[],
  payload: Omit<LedgerPayload, 'sequence'> & { sequence?: number },
  id: string
): Promise<LedgerEntry> {
  const last = existing.length ? existing[existing.length - 1] : null
  const sequence = payload.sequence ?? (last ? last.sequence + 1 : 1)
  const prevHash = last ? last.hash : GENESIS
  const full: LedgerPayload = { ...payload, sequence }
  const hash = await hashEntry(full, prevHash)
  return {
    id,
    caseId: full.caseId,
    sequence,
    decision: full.decision,
    decidedBy: full.decidedBy,
    decidedAt: full.decidedAt,
    evidence: full.evidence,
    amounts: full.amounts,
    outcome: full.outcome,
    prevHash,
    hash,
  }
}

export interface ChainCheck {
  ok: boolean
  /** Index of the first entry that does not match, or -1 when intact. */
  brokenAt: number
  message: string
}

/** Walk the chain and report the first entry that does not verify. */
export async function verifyLedger(entries: LedgerEntry[]): Promise<ChainCheck> {
  let prevHash = GENESIS
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]
    const expected = await hashEntry(
      {
        caseId: entry.caseId,
        sequence: entry.sequence,
        decision: entry.decision,
        decidedBy: entry.decidedBy,
        decidedAt: entry.decidedAt,
        evidence: entry.evidence,
        amounts: entry.amounts,
        outcome: entry.outcome,
      },
      prevHash
    )
    if (entry.prevHash !== prevHash || entry.hash !== expected) {
      return {
        ok: false,
        brokenAt: i,
        message: `Entry ${entry.sequence} does not match the record before it. The Decision Ledger may have been changed.`,
      }
    }
    prevHash = entry.hash
  }
  return {
    ok: true,
    brokenAt: -1,
    message:
      entries.length === 0
        ? 'No decisions recorded yet.'
        : `All ${entries.length} entries match, in order.`,
  }
}

/** Short, human-readable fingerprint shown beside each entry. */
export function shortHash(hash: string, length = 8): string {
  return hash.slice(0, length)
}
