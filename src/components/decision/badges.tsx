import { FlaskConical, Info } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useI18n } from '@/i18n'
import { Badge } from '@/components/ui/badge'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { CASE_STAGES, type CaseStage } from '@/domain/types'

/**
 * "Sample" is shown on every piece of demo data, so nothing can be mistaken for
 * a real company's information.
 */
export function SampleBadge({
  className,
  withTooltip = true,
}: {
  className?: string
  withTooltip?: boolean
}) {
  const { t } = useI18n()
  const badge = (
    <Badge
      variant="outline"
      className={cn(
        // Amber text on a pale amber fill: 5.9:1 in the light theme.
        'gap-1 border-dashed border-warning/60 bg-warning/10 text-warning-text',
        className
      )}
      data-testid="sample-badge"
    >
      <FlaskConical className="size-3" aria-hidden="true" />
      {t('common.sample')}
    </Badge>
  )
  if (!withTooltip) return badge
  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>{badge}</TooltipTrigger>
        <TooltipContent className="max-w-xs">
          <p>{t('common.sampleLong')}</p>
          <p className="mt-1 text-xs opacity-80">{t('common.nothingProven')}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

/** The standing note that sits under every public-report figure. */
export function SampleFigureNote({ className }: { className?: string }) {
  const { t } = useI18n()
  return (
    <p
      className={cn(
        'flex items-start gap-2 rounded-lg border border-dashed border-warning/50 bg-warning/5 p-3 text-sm text-muted-foreground',
        className
      )}
    >
      <Info className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
      <span>
        <strong className="font-semibold text-foreground">
          {t('common.sampleLong')}
        </strong>{' '}
        {t('common.nothingProven')}
      </span>
    </p>
  )
}

/** Stage shown as a pill, with its position in the workflow. */
export function StageBadge({ stage }: { stage: CaseStage }) {
  const { t } = useI18n()
  const index = CASE_STAGES.indexOf(stage)
  return (
    <Badge variant="secondary" className="gap-1.5">
      <span
        className="inline-block size-1.5 rounded-full bg-primary"
        aria-hidden="true"
      />
      {t(`stage.${stage}`)}
      <span className="sr-only">
        , step {index + 1} of {CASE_STAGES.length}
      </span>
    </Badge>
  )
}

/** The workflow drawn as a track, so progress is visible without colour alone. */
export function StageTrack({
  stage,
  className,
}: {
  stage: CaseStage
  className?: string
}) {
  const { t } = useI18n()
  const current = CASE_STAGES.indexOf(stage)
  return (
    <ol className={cn('flex flex-wrap gap-x-1 gap-y-2', className)} aria-label={t('workspace.stageProgress')}>
      {CASE_STAGES.map((s, i) => {
        const done = i < current
        const active = i === current
        return (
          <li key={s} className="flex items-center gap-1">
            <span
              aria-current={active ? 'step' : undefined}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs',
                active && 'border-primary bg-primary text-primary-foreground font-medium',
                done && 'border-border bg-muted text-muted-foreground',
                !active && !done && 'border-border bg-card text-muted-foreground'
              )}
            >
              {/* A check mark, not colour alone, marks finished steps. */}
              {done ? <span aria-hidden="true">✓</span> : null}
              {active ? <span aria-hidden="true">●</span> : null}
              {t(`stage.${s}`)}
            </span>
            {i < CASE_STAGES.length - 1 ? (
              <span className="text-muted-foreground" aria-hidden="true">
                →
              </span>
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}

/** A person's initials, so we never need a stock photo or a fake avatar. */
export function PersonChip({
  name,
  initials,
  role,
  className,
}: {
  name: string
  initials: string
  role?: string
  className?: string
}) {
  const { t } = useI18n()
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span
        className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary"
        aria-hidden="true"
      >
        {initials}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{name}</span>
        {role ? (
          <span className="block truncate text-xs text-muted-foreground">
            {t(`role.${role}`)}
          </span>
        ) : null}
      </span>
    </span>
  )
}
