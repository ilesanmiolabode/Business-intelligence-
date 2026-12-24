import type { Finding, Scenario } from './types'

/**
 * What-if tests.
 *
 * A scenario changes one assumption and shows the effect, with a range. It is
 * always labelled as a scenario and never shown as a result. Every number here
 * is arithmetic over the case's own figures — nothing is estimated by a model.
 */

export interface ScenarioInput {
  caseId: string
  /** How many months late customers pay. */
  lateMonths: number
  /** Share of the money that never arrives, 0 to 1. */
  neverPaidShare: number
  /** Annual cost of money used for the delay, 0 to 1. */
  annualCostOfMoney?: number
  currency: string
  createdBy: string
  createdAt: string
  id: string
  name?: string
}

export interface ScenarioResult {
  scenario: Scenario
  /** The identified amount the test was run on. */
  base: number
  /** Cost of the delay alone, before any non-payment. */
  delayCost: number
  /** Money assumed never to arrive. */
  neverPaid: number
  /** One-sentence reading of the result. */
  reading: string
}

/**
 * Cost of waiting.
 *
 * delayCost = base x annualCostOfMoney x (lateMonths / 12)
 * neverPaid = base x neverPaidShare
 * result    = delayCost + neverPaid
 *
 * The range widens the non-payment share by 20% either way, so a person can
 * see how much the answer depends on that assumption.
 */
export function runScenario(
  base: number,
  input: ScenarioInput,
  opts: { annualCostOfMoney?: number } = {}
): ScenarioResult {
  const annual = opts.annualCostOfMoney ?? 0.22
  const lateMonths = Math.max(0, Math.min(60, input.lateMonths))
  const neverPaidShare = Math.max(0, Math.min(1, input.neverPaidShare))

  const delayCost = base * annual * (lateMonths / 12)
  const neverPaid = base * neverPaidShare
  const result = delayCost + neverPaid

  const lowShare = Math.max(0, neverPaidShare * 0.8)
  const highShare = Math.min(1, neverPaidShare * 1.2)
  const rangeLow = base * annual * (lateMonths / 12) * 0.85 + base * lowShare
  const rangeHigh = base * annual * (lateMonths / 12) * 1.15 + base * highShare

  const scenario: Scenario = {
    id: input.id,
    caseId: input.caseId,
    name: input.name ?? `Payments ${lateMonths} months late, ${Math.round(neverPaidShare * 100)}% never paid`,
    lateMonths,
    neverPaidShare,
    result: round2(result),
    rangeLow: round2(rangeLow),
    rangeHigh: round2(rangeHigh),
    currency: input.currency,
    createdBy: input.createdBy,
    createdAt: input.createdAt,
  }

  return {
    scenario,
    base,
    delayCost: round2(delayCost),
    neverPaid: round2(neverPaid),
    reading:
      `If payments arrive ${lateMonths} months late and ${Math.round(neverPaidShare * 100)}% never arrive, ` +
      `about ${round2(result).toLocaleString('en-NG')} of the identified money is at risk. ` +
      `This is a labelled estimate, not a result.`,
  }
}

/** Sum of the identified amounts on a set of findings. Code-calculated. */
export function baseFromFindings(findings: Finding[]): number {
  return findings.reduce((sum, f) => sum + f.amount.amount, 0)
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/** Forecast with a range, clearly labelled. Never shown as a fact. */
export interface Forecast {
  label: string
  low: number
  mid: number
  high: number
  method: string
  caveat: string
}

export function forecastFromScenario(result: ScenarioResult): Forecast {
  return {
    label: 'Labelled estimate',
    low: result.scenario.rangeLow,
    mid: result.scenario.result,
    high: result.scenario.rangeHigh,
    method:
      'Straight-line arithmetic over the case\'s own identified amount, with the non-payment share widened by 20% either way.',
    caveat: 'An estimate, not a result. Only money marked received counts as a result.',
  }
}
