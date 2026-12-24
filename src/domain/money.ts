import type { Money, MoneyAmount, MoneyTriple } from './types'
import { MONEY_AMOUNTS } from './types'

/**
 * Money is always shown with its currency, its unit and the date it was
 * measured on. Figures are always calculated by code — never estimated by a
 * language model and presented as a result.
 */

export interface FormatOptions {
  currency?: string
  locale?: string
  /** Show two decimals. Off by default for large company figures. */
  precise?: boolean
}

const LOCALE_DEFAULT = 'en-NG'

/** "₦46.4 billion" — the shape used across the sample cases. */
export function formatBillions(
  value: number,
  currency = 'NGN',
  asOf?: string,
  opts: FormatOptions = {}
): string {
  const locale = opts.locale ?? LOCALE_DEFAULT
  const decimals = opts.precise ? 3 : 1
  const n = new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)

  const symbol = currencySymbol(currency, locale)
  const unit = unitLabel(currency, value)
  const stamp = asOf ? `, ${formatDate(asOf, locale)}` : ''
  return `${symbol}${n} ${unit}${stamp}`
}

/** Full amount, e.g. "₦1,600,000,000". */
export function formatMoney(money: Money, opts: FormatOptions = {}): string {
  const locale = opts.locale ?? LOCALE_DEFAULT
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: money.currency,
      maximumFractionDigits: opts.precise ? 2 : 0,
    }).format(money.amount)
  } catch {
    // Unknown currency code: fall back to a plain number with the code beside it.
    return `${money.currency} ${new Intl.NumberFormat(locale).format(money.amount)}`
  }
}

export function currencySymbol(currency: string, locale = LOCALE_DEFAULT): string {
  try {
    const parts = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
    }).formatToParts(0)
    return parts.find((p) => p.type === 'currency')?.value ?? currency
  } catch {
    return currency
  }
}

/** Nigerian naira and a few common units read naturally in words. */
function unitLabel(currency: string, value: number): string {
  if (currency === 'NGN') return 'billion'
  if (Math.abs(value) >= 1000) return 'thousand'
  return ''
}

export function formatPercent(value: number, locale = LOCALE_DEFAULT, digits = 1): string {
  return `${new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)}%`
}

export function formatDate(iso: string, locale = LOCALE_DEFAULT): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d)
}

export function formatDateTime(iso: string, locale = LOCALE_DEFAULT): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}

/** "3 days ago" style relative time, used on activity and case lists. */
export function relativeTime(iso: string, now = Date.now(), locale = LOCALE_DEFAULT): string {
  const d = new Date(iso).getTime()
  if (Number.isNaN(d)) return iso
  const diff = Math.max(0, now - d)
  const mins = Math.round(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.round(hours / 24)
  if (days < 31) return `${days} day${days === 1 ? '' : 's'} ago`
  return formatDate(iso, locale)
}

/** Percentage change from earlier to later, with the direction named. */
export interface Change {
  absolute: number
  percent: number
  direction: 'up' | 'down' | 'flat'
  label: string
}

export function changeBetween(earlier: number, later: number): Change {
  const absolute = later - earlier
  const percent = earlier === 0 ? 0 : (absolute / Math.abs(earlier)) * 100
  const direction: Change['direction'] =
    Math.abs(percent) < 0.05 ? 'flat' : percent > 0 ? 'up' : 'down'
  const word = direction === 'up' ? 'up' : direction === 'down' ? 'down' : 'unchanged'
  return {
    absolute,
    percent,
    direction,
    label: `${word} ${formatPercent(Math.abs(percent))}`,
  }
}

/** Sum the three amounts across a set of cases. */
export function totalTriple(cases: { amounts: MoneyTriple }[]): MoneyTriple {
  return cases.reduce<MoneyTriple>(
    (acc, c) => ({
      identified: acc.identified + c.amounts.identified,
      approved: acc.approved + c.amounts.approved,
      received: acc.received + c.amounts.received,
    }),
    { identified: 0, approved: 0, received: 0 }
  )
}

/**
 * How much of the approved money has actually come back.
 * Only `received` counts as a result — never approved, never identified.
 */
export function recoveryRate(triple: MoneyTriple): number {
  if (triple.approved <= 0) return 0
  return triple.received / triple.approved
}

/** Plain-language reading of a chart's numbers, one sentence. */
export function chartReading(
  subject: string,
  earlier: number,
  later: number,
  unit = 'billion'
): string {
  const change = changeBetween(earlier, later)
  const folds = earlier > 0 ? later / earlier : 0
  const foldText =
    folds >= 2
      ? `grew ${folds >= 7 ? 'sevenfold' : `${Math.round(folds)} times`} `
      : folds > 0 && folds < 0.5
        ? `fell to ${Math.round(folds * 100)}% `
        : ''
  if (change.direction === 'flat') {
    return `${subject} stayed about the same at ${later} ${unit}.`
  }
  return `${subject} ${foldText}${change.direction} ${Math.abs(change.percent).toFixed(1)}% to ${later} ${unit}.`
}

export const MONEY_LABELS: Record<MoneyAmount, string> = {
  identified: 'Identified',
  approved: 'Approved',
  received: 'Received',
}

export const MONEY_EXPLANATIONS: Record<MoneyAmount, string> = {
  identified: 'Our checks suggest this money may be missing. Nobody has approved it yet.',
  approved: 'A person with the right to approve has signed this off. The money has not arrived yet.',
  received: 'Money that actually landed, confirmed with evidence by the right person.',
}

export function amountList(triple: MoneyTriple): { key: MoneyAmount; value: number }[] {
  return MONEY_AMOUNTS.map((key) => ({ key, value: triple[key] }))
}
