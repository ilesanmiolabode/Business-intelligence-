import { Link, useLocation } from '@tanstack/react-router'
import { cn } from '@/lib/utils'
import { useNavGroups } from '@/components/layout/sidebar-nav'

/**
 * On phones the navigation collapses to a bottom bar with the four places a
 * person goes most often. Every target is at least 44px.
 */
export function MobileNav() {
  const groups = useNavGroups()
  const location = useLocation()
  const items = groups.flatMap((g) => g.items).slice(0, 4)

  return (
    <nav
      aria-label="Primary"
      className="no-print fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-4">
        {items.map((item) => {
          const active =
            location.pathname === item.to ||
            location.pathname.startsWith(`${item.to}/`)
          return (
            <li key={item.key}>
              <Link
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-16 flex-col items-center justify-center gap-1 rounded-sm px-1 py-2 text-xs',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  'focus:outline-2 focus:outline-offset-2 focus:outline-ring',
                  active ? 'font-semibold text-primary' : 'text-muted-foreground'
                )}
              >
                <item.icon className="size-5" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
                {item.badge ? (
                  <span className="absolute" aria-hidden="true" />
                ) : null}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
