import * as React from 'react'
import { cn } from '@/lib/utils'

/**
 * A progress bar.
 *
 * Written without a dependency so the value is exposed to screen readers as a
 * real progressbar, with the percentage as its text.
 */
function Progress({
  className,
  value = 0,
  label,
  ...props
}: React.ComponentProps<'div'> & { value?: number; label?: string }) {
  const clamped = Math.max(0, Math.min(100, value))
  return (
    <div
      data-slot="progress"
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={cn(
        'relative h-2 w-full overflow-hidden rounded-full bg-muted',
        className
      )}
      {...props}
    >
      <div
        data-slot="progress-indicator"
        className="h-full w-full flex-1 bg-primary transition-all"
        style={{ transform: `translateX(-${100 - clamped}%)` }}
      />
    </div>
  )
}

export { Progress }
