import { useLocation } from '@tanstack/react-router'
import { getCookie } from '@/lib/cookies'
import { cn } from '@/lib/utils'
import { useI18n } from '@/i18n'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/layout/app-sidebar'
import { MobileNav } from '@/components/layout/mobile-nav'
import { SampleModeBanner } from '@/components/decision/sample-mode'
import { useSessionStore } from '@/stores/session-store'
import { useIdleSignOut } from '@/hooks/use-idle-sign-out'

/**
 * The signed-in shell: sidebar on wide screens, a bottom bar on phones, a
 * header with the appearance and language switches, and a sample-mode banner
 * that always says who you are viewing as.
 */
export function AuthenticatedLayout({ children }: { children?: React.ReactNode }) {
  const defaultOpen = getCookie('sidebar_state') !== 'false'
  const sampleMode = useSessionStore((s) => s.sampleMode)
  const { t } = useI18n()
  const location = useLocation()

  // End the session after a period with no activity.
  useIdleSignOut()

  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      {/* One skip link, the first thing in the tab order. */}
      <a className="skip-link" href="#content">
        {t('nav.skipToMain')}
      </a>
      <AppSidebar />
      <SidebarInset
        className={cn(
          '@container/content',
          'has-data-[layout=fixed]:h-svh',
          'peer-data-[variant=inset]:has-data-[layout=fixed]:h-[calc(100svh-(var(--spacing)*4))]'
        )}
      >
        {/* Each page renders its own AppHeader, so the title is the page's. */}
        {sampleMode ? <SampleModeBanner /> : null}
        <main
          id="content"
          tabIndex={-1}
          data-page={location.pathname}
          className="px-4 pb-24 pt-4 md:pb-8 @7xl/content:mx-auto @7xl/content:w-full @7xl/content:max-w-7xl"
        >
          {children}
        </main>
        <MobileNav />
      </SidebarInset>
    </SidebarProvider>
  )
}
