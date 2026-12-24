import { HelpCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useI18n } from '@/i18n'
import { MONEY_EXPLANATIONS, MONEY_LABELS, formatBillions } from '@/domain/money'
import type { MoneyAmount, MoneyTriple } from '@/domain/types'
import { MONEY_AMOUNTS } from '@/domain/types'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'

/**
 * The three amounts, always shown separately: identified, approved, received.
 * Only received is ever counted as a result.
 */
export function Amounts({
  triple,
  currency = 'NGN',
  asOf,
  size = 'md',
  className,
}: {
  triple: MoneyTriple
  currency?: string
  asOf?: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const { t } = useI18n()

  const valueClass =
    size === 'lg'
      ? 'text-2xl font-semibold'
      : size === 'sm'
        ? 'text-base font-medium'
        : 'text-xl font-semibold'

  return (
    <dl
      className={cn('grid gap-3 sm:grid-cols-3', className)}
      aria-label={t('money.summary')}
    >
      {MONEY_AMOUNTS.map((key) => (
        <div
          key={key}
          className={cn(
            'rounded-lg border bg-card p-3',
            key === 'received' && triple.received > 0 && 'border-success/40'
          )}
        >
          <dt className="flex items-center gap-1 text-sm text-muted-foreground">
            <span>{t(`money.${key}`)}</span>
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex size-5 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
                    aria-label={t(`money.${key}.help`)}
                  >
                    <HelpCircle className="size-3.5" aria-hidden="true" />
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  <p>{t(`money.${key}.help`)}</p>
                  <p className="mt-1 text-xs opacity-80">{MONEY_EXPLANATIONS[key]}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </dt>
          <dd className={cn('mt-1 tabular-nums', valueClass)}>
            {formatBillions(triple[key], currency, asOf)}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** A single amount, labelled, for tables and rows. */
export function Amount({
  amount,
  triple,
  currency = 'NGN',
  asOf,
}: {
  amount: MoneyAmount
  triple: MoneyTriple
  currency?: string
  asOf?: string
}) {
  const { t } = useI18n()
  return (
    <span className="whitespace-nowrap tabular-nums">
      <span className="sr-only">{t(`money.${amount}`)}: </span>
      {formatBillions(triple[amount], currency, asOf)}
    </span>
  )
}

/** Three amounts as a compact inline row, for case cards. */
export function AmountsInline({
  triple,
  currency = 'NGN',
  className,
}: {
  triple: MoneyTriple
  currency?: string
  className?: string
}) {
  const { t } = useI18n()
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-1 text-sm', className)}>
      {MONEY_AMOUNTS.map((key) => (
        <li key={key} className="flex items-baseline gap-1.5">
          <span className="text-xs text-muted-foreground">{t(`money.${key}`)}</span>
          <span className="tabular-nums font-medium">
            {formatBillions(triple[key], currency)}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** The three columns used in reports and exports. */
export function AmountsTable({
  triple,
  currency = 'NGN',
  asOf,
}: {
  triple: MoneyTriple
  currency?: string
  asOf?: string
}) {
  const { t } = useI18n()
  return (
    <div className="table-scroll">
      <table className="w-full text-sm">
        <caption className="sr-only">{t('money.summary')}</caption>
        <thead>
          <tr className="border-b text-start">
            {MONEY_AMOUNTS.map((key) => (
              <th key={key} scope="col" className="py-2 pe-4 text-start font-medium">
                {MONEY_LABELS[key]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {MONEY_AMOUNTS.map((key) => (
              <td key={key} className="py-2 pe-4 tabular-nums">
                {formatBillions(triple[key], currency, asOf)}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  )
}
