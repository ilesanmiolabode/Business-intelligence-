import { useLocation } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { Header } from '@/components/layout/header'
import { Separator } from '@/components/ui/separator'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { ThemeSwitch, LanguageSwitch } from '@/components/decision/controls'
import { SwitchTestUser } from '@/components/decision/sample-mode'
import { useSessionStore } from '@/stores/session-store'
import { Settings2 } from 'lucide-react'

/**
 * Header for signed-in pages: the page title, the appearance and language
 * switches, and the sample-mode user switcher.
 */
export function AppHeader({ title, actions }: { title?: string; actions?: React.ReactNode }) {
  const { t } = useI18n()
  const sampleMode = useSessionStore((s) => s.sampleMode)
  const location = useLocation()

  const section = location.pathname.split('/').filter(Boolean)[0] ?? 'home'

  return (
    <Header fixed data-app-header>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <h1 className="truncate text-base font-semibold">
          {title ?? t(`nav.${section === 'admin' ? 'team' : section}`)}
        </h1>
        {sampleMode ? <SwitchTestUser className="hidden lg:flex" /> : null}
      </div>
      <div className="flex items-center gap-2">
        {actions}
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="icon" aria-label={t('a11y.themeSwitch')}>
              <Settings2 aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 space-y-4">
            <ThemeSwitch />
            <Separator />
            <LanguageSwitch />
          </PopoverContent>
        </Popover>
      </div>
    </Header>
  )
}

export function HeaderActions({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn('flex items-center gap-2', className)}>{children}</div>
}
