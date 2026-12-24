import { Link } from '@tanstack/react-router'
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarRail } from '@/components/ui/sidebar'
import { NavGroup } from './nav-group'
import { NavUser } from './nav-user'
import { useNavGroups } from './sidebar-nav'

/** The wordmark. No fake logo, no invented customer names. */
function AppTitle() {
  return (
    <Link
      to="/home"
      className="flex items-center gap-2 rounded-md px-1 py-1 font-semibold"
    >
      <span
        className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" strokeLinecap="round" />
        </svg>
      </span>
      <span className="truncate text-sm">Decision Layer</span>
    </Link>
  )
}

export function AppSidebar() {
  const groups = useNavGroups()
  return (
    <Sidebar variant="inset" data-sidebar="true">
      <SidebarHeader>
        <AppTitle />
      </SidebarHeader>
      <SidebarContent>
        {groups.map((g) => (
          <NavGroup key={g.key} group={g} />
        ))}
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
