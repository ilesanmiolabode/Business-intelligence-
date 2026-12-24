import { useId } from 'react'
import { cn } from '@/lib/utils'
import { useI18n } from '@/i18n'

/**
 * A small, accessible chart.
 *
 * Meaning is never carried by colour alone: every bar carries its value as
 * text, each series has its own pattern, and a full data table sits behind the
 * chart for screen readers. Every chart also carries a one-sentence reading.
 */

export interface Series {
  key: string
  label: string
  value: number
  /** A short pattern name, so the series is distinguishable without colour. */
  pattern?: 'solid' | 'diagonal' | 'dots' | 'cross' | 'horizontal'
}

const PATTERN_FILL: Record<NonNullable<Series['pattern']>, string> = {
  solid: 'var(--chart-1)',
  diagonal: 'url(#dl-pattern-diagonal)',
  dots: 'url(#dl-pattern-dots)',
  cross: 'url(#dl-pattern-cross)',
  horizontal: 'url(#dl-pattern-horizontal)',
}

const PATTERN_COLOUR = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
]

const PATTERN_NAMES: NonNullable<Series['pattern']>[] = [
  'solid',
  'diagonal',
  'dots',
  'cross',
  'horizontal',
]

function Patterns() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="dl-pattern-diagonal" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="var(--chart-2)" />
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--background)" strokeWidth="2" />
        </pattern>
        <pattern id="dl-pattern-dots" width="6" height="6" patternUnits="userSpaceOnUse">
          <rect width="6" height="6" fill="var(--chart-3)" />
          <circle cx="3" cy="3" r="1.4" fill="var(--background)" />
        </pattern>
        <pattern id="dl-pattern-cross" width="6" height="6" patternUnits="userSpaceOnUse">
          <rect width="6" height="6" fill="var(--chart-4)" />
          <path d="M0 0 L6 6 M6 0 L0 6" stroke="var(--background)" strokeWidth="1.2" />
        </pattern>
        <pattern id="dl-pattern-horizontal" width="6" height="6" patternUnits="userSpaceOnUse">
          <rect width="6" height="6" fill="var(--chart-5)" />
          <line x1="0" y1="3" x2="6" y2="3" stroke="var(--background)" strokeWidth="2" />
        </pattern>
      </defs>
    </svg>
  )
}

export function BarChart({
  series,
  caption,
  reading,
  unit = 'NGN billions',
  className,
}: {
  series: Series[]
  caption: string
  /** One sentence that reads the chart for a person. */
  reading: string
  unit?: string
  className?: string
}) {
  const { t } = useI18n()
  const tableId = useId()
  const max = Math.max(1, ...series.map((s) => Math.abs(s.value)))

  return (
    <figure className={cn('space-y-3', className)}>
      <Patterns />
      <figcaption className="text-sm font-medium">{caption}</figcaption>

      <div className="space-y-2" role="img" aria-label={`${caption}. ${reading}`}>
        {series.map((s, i) => {
          const pattern = s.pattern ?? PATTERN_NAMES[i % PATTERN_NAMES.length]
          const width = Math.max(1.5, (Math.abs(s.value) / max) * 100)
          return (
            <div key={s.key} className="flex items-center gap-3">
              <span className="w-32 shrink-0 truncate text-xs text-muted-foreground">
                {s.label}
              </span>
              <span className="relative h-5 flex-1 overflow-hidden rounded bg-muted">
                <span
                  className="absolute inset-y-0 start-0 rounded"
                  style={{
                    width: `${width}%`,
                    background: PATTERN_FILL[pattern],
                    backgroundColor: PATTERN_COLOUR[i % PATTERN_COLOUR.length],
                  }}
                />
              </span>
              <span className="w-28 shrink-0 text-end text-xs tabular-nums">
                {s.value.toLocaleString('en-NG')}
              </span>
            </div>
          )
        })}
      </div>

      <p className="text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{t('analysis.chartReading', { text: reading })}</span>
      </p>
      <p className="text-xs text-muted-foreground">{unit}</p>

      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
          {t('data.preview')}
        </summary>
        <div className="table-scroll mt-2">
          <table className="w-full text-sm" id={tableId}>
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr className="border-b text-start">
                <th scope="col" className="py-1.5 pe-4 text-start font-medium">
                  {t('common.all')}
                </th>
                <th scope="col" className="py-1.5 pe-4 text-end font-medium">
                  {unit}
                </th>
              </tr>
            </thead>
            <tbody>
              {series.map((s) => (
                <tr key={s.key} className="border-b last:border-0">
                  <th scope="row" className="py-1.5 pe-4 text-start font-normal">
                    {s.label}
                  </th>
                  <td className="py-1.5 pe-4 text-end tabular-nums">
                    {s.value.toLocaleString('en-NG')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}

/** Two-value comparison with an arrow, used for the public-report figures. */
export function FigurePair({
  label,
  earlier,
  later,
  unit = 'NGN billions',
  asOfEarlier,
  asOfLater,
  note,
  className,
}: {
  label: string
  earlier: number
  later: number
  unit?: string
  asOfEarlier?: string
  asOfLater?: string
  note?: string
  className?: string
}) {
  const flat = later === earlier
  const change = later - earlier
  const changeAbs = Math.abs(change)
  // Calm, plain change reading in muted grey: never an alarming red on a small
  // move, and never presented as recovered money. The arrow is temporal only.
  const changeText = flat
    ? 'Unchanged'
    : `${change > 0 ? 'Up' : 'Down'} ${changeAbs.toLocaleString('en-NG')} ${unit}`
  return (
    <div className={cn('rounded-lg border bg-card p-3', className)}>
      <p className="text-sm font-medium">{label}</p>
      <p className="mt-1 flex flex-wrap items-baseline gap-2 text-sm tabular-nums">
        <span className="text-muted-foreground line-through decoration-1">
          {earlier.toLocaleString('en-NG')}
        </span>
        <span aria-hidden="true">{flat ? '=' : '→'}</span>
        <span className="font-semibold">{later.toLocaleString('en-NG')}</span>
        <span className="text-xs text-muted-foreground">{unit}</span>
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {changeText}
        {asOfEarlier && asOfLater ? ` · ${asOfEarlier} to ${asOfLater}` : ''}
        {note ? `. ${note}` : ''}
      </p>
    </div>
  )
}
