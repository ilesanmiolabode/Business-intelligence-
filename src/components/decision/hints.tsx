import { HelpCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useI18n } from '@/i18n'
import { GLOSSARY, type GlossaryEntry } from '@/domain/plain-language'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'

/**
 * "What does this mean?" hints, so a person never has to leave a screen to
 * understand a word. The glossary is the same list used on the Help page.
 */
export function GlossaryHint({
  term,
  children,
  className,
}: {
  /** The plain term, exactly as it appears in the glossary. */
  term: string
  children?: React.ReactNode
  className?: string
}) {
  const entry: GlossaryEntry | undefined = GLOSSARY.find(
    (g) => g.term.toLowerCase() === term.toLowerCase()
  )
  if (!entry) return <>{children}</>
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'inline-flex items-center gap-1 underline decoration-dotted underline-offset-4 hover:decoration-solid',
            className
          )}
        >
          {children ?? entry.term}
          <HelpCircle className="size-3.5 text-muted-foreground" aria-hidden="true" />
          <span className="sr-only">(what does this mean?)</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="max-w-xs text-sm">
        <p className="font-medium">{entry.term}</p>
        <p className="mt-1 text-muted-foreground">{entry.meaning}</p>
        {entry.insteadOf?.length ? (
          <p className="mt-2 text-xs text-muted-foreground">
            We never say: {entry.insteadOf.join(', ')}.
          </p>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}

/** A small "?" button that opens the glossary entry for a term. */
export function GlossaryButton({ term }: { term: string }) {
  const { t } = useI18n()
  const entry = GLOSSARY.find((g) => g.term.toLowerCase() === term.toLowerCase())
  if (!entry) return null
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex size-5 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
          aria-label={`${t('common.whatDoesThisMean')} ${term}`}
        >
          <HelpCircle className="size-3.5" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="max-w-xs text-sm">
        <p className="font-medium">{entry.term}</p>
        <p className="mt-1 text-muted-foreground">{entry.meaning}</p>
      </PopoverContent>
    </Popover>
  )
}

/**
 * Exports carry who exported them and when, so a printed or downloaded report
 * can always be traced back to the person who made it.
 */
export function ExportWatermark({ who, when }: { who: string; when: string }) {
  const { t } = useI18n()
  return (
    <p
      className="mt-6 border-t pt-3 text-xs text-muted-foreground"
      data-testid="export-watermark"
    >
      {t('report.watermark', { who, when })}
    </p>
  )
}
