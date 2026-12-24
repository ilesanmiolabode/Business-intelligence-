import type { LucideIcon } from 'lucide-react'
import { Inbox, RotateCcw, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useI18n } from '@/i18n'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

/**
 * Every list and page has three states: loading, empty and error.
 * Each one says what to do next, in plain words.
 */

export function PageSkeleton({
  rows = 3,
  className,
}: {
  rows?: number
  className?: string
}) {
  return (
    <div
      className={cn('space-y-4', className)}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">Loading</span>
      <Skeleton className="h-8 w-48" />
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className="h-28 w-full" />
        ))}
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  )
}

export function CardSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-busy="true">
      <span className="sr-only">Loading</span>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-xl border bg-card p-4">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="mt-3 h-4 w-full" />
          <Skeleton className="mt-2 h-4 w-1/2" />
          <Skeleton className="mt-4 h-9 w-full" />
        </div>
      ))}
    </div>
  )
}

export function EmptyState({
  title,
  body,
  action,
  icon: Icon = Inbox,
  className,
}: {
  title: string
  body?: string
  action?: React.ReactNode
  icon?: LucideIcon
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed bg-card px-6 py-12 text-center',
        className
      )}
    >
      <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-muted">
        <Icon className="size-6 text-muted-foreground" aria-hidden="true" />
      </span>
      <h3 className="text-lg font-semibold">{title}</h3>
      {body ? <p className="mt-2 max-w-md text-sm text-muted-foreground">{body}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}

export function ErrorState({
  title,
  body,
  onRetry,
  retryLabel,
  className,
}: {
  title?: string
  body?: string
  onRetry?: () => void
  retryLabel?: string
  className?: string
}) {
  const { t } = useI18n()
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-destructive/40 bg-card px-6 py-12 text-center',
        className
      )}
    >
      <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-destructive/10">
        <TriangleAlert className="size-6 text-destructive" aria-hidden="true" />
      </span>
      <h3 className="text-lg font-semibold">{title ?? t('state.error.title')}</h3>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        {body ?? t('state.error.body')}
      </p>
      {onRetry ? (
        <Button variant="outline" className="mt-5" onClick={onRetry}>
          <RotateCcw aria-hidden="true" />
          {retryLabel ?? t('state.error.action')}
        </Button>
      ) : null}
    </div>
  )
}

/** Shown when a person is signed out and tries to open a signed-in page. */
export function AccessDeniedState({
  title,
  body,
  action,
}: {
  title?: string
  body?: string
  action?: React.ReactNode
}) {
  const { t } = useI18n()
  return (
    <EmptyState
      title={title ?? t('state.error.denied')}
      body={body ?? t('state.error.denied.action')}
      icon={TriangleAlert}
      action={action}
    />
  )
}
