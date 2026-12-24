import { Eye, FlaskConical, LogOut, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useI18n } from '@/i18n'
import { SAMPLE_PEOPLE, personById } from '@/domain/sample-data'
import { useSessionStore } from '@/stores/session-store'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

/**
 * Sample mode always says who you are viewing as, and never mixes with real
 * company information.
 */
export function SampleModeBanner({ className }: { className?: string }) {
  const { t } = useI18n()
  const viewingAsId = useSessionStore((s) => s.viewingAsId)
  const leaveSampleMode = useSessionStore((s) => s.leaveSampleMode)
  const person = viewingAsId ? personById(viewingAsId) : undefined
  if (!person) return null

  return (
    <div
      className={cn(
        'no-print flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-warning/40 bg-warning/10 px-4 py-2 text-sm',
        className
      )}
      role="status"
    >
      <span className="inline-flex items-center gap-1.5 font-medium">
        <FlaskConical className="size-4" aria-hidden="true" />
        {t('sample.banner')}
      </span>
      <span className="text-muted-foreground">
        {t('sample.viewingAs', {
          name: person.name,
          role: t(`role.${person.role}`),
        })}
      </span>
      <span className="hidden text-xs text-muted-foreground md:inline">
        {t('sample.noRealData')}
      </span>
      <Button
        variant="ghost"
        size="sm"
        className="ms-auto"
        onClick={leaveSampleMode}
      >
        <LogOut aria-hidden="true" />
        {t('sample.exit')}
      </Button>
    </div>
  )
}

/** "Switch test user" — sample mode only. */
export function SwitchTestUser({ className }: { className?: string }) {
  const { t } = useI18n()
  const viewingAsId = useSessionStore((s) => s.viewingAsId)
  const switchTestUser = useSessionStore((s) => s.switchTestUser)

  return (
    <div className={cn('no-print flex flex-wrap items-center gap-2', className)}>
      <label
        htmlFor="switch-test-user"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
      >
        <Users className="size-4" aria-hidden="true" />
        {t('sample.switchUser')}
      </label>
      <Select value={viewingAsId ?? undefined} onValueChange={switchTestUser}>
        <SelectTrigger id="switch-test-user" className="h-9 w-52">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SAMPLE_PEOPLE.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.name} — {t(`role.${p.role}`)}
              {p.team ? ` (${p.team})` : ''}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** A read-only marker for the public sample case pages. */
export function ReadOnlyNote({ className }: { className?: string }) {
  const { t } = useI18n()
  return (
    <p
      className={cn(
        'inline-flex items-center gap-2 rounded-lg border border-dashed bg-muted/50 px-3 py-2 text-sm text-muted-foreground',
        className
      )}
    >
      <Eye className="size-4" aria-hidden="true" />
      {t('sample.readOnly')}
    </p>
  )
}
