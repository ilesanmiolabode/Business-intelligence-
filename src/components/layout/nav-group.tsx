import { Link, useLocation } from '@tanstack/react-router'
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { Badge } from '@/components/ui/badge'
import type { NavGroupDef } from './sidebar-nav'

export function NavGroup({ group }: { group: NavGroupDef }) {
  const { setOpenMobile } = useSidebar()
  const href = useLocation({ select: (location) => location.href })

  return (
    <SidebarGroup>
      <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
      <SidebarMenu>
        {group.items.map((item) => (
          <SidebarMenuItem key={item.key}>
            <SidebarMenuButton
              asChild
              isActive={isActive(href, item.to)}
              tooltip={item.label}
            >
              <Link to={item.to} onClick={() => setOpenMobile(false)}>
                <item.icon aria-hidden="true" />
                <span>{item.label}</span>
                {item.badge ? (
                  <Badge className="ms-auto rounded-full px-1.5 py-0 text-xs">
                    {item.badge}
                    <span className="sr-only"> items</span>
                  </Badge>
                ) : null}
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  )
}

function isActive(href: string, to: string): boolean {
  const path = href.split('?')[0]
  return path === to || path.startsWith(`${to}/`)
}
