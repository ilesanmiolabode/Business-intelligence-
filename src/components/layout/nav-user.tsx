import { Link, useNavigate } from '@tanstack/react-router'
import { LifeBuoy, LogOut, Settings } from 'lucide-react'
import useDialogState from '@/hooks/use-dialog-state'
import { useI18n } from '@/i18n'
import { useCurrentPerson } from '@/stores/session-store'
import { useSessionStore } from '@/stores/session-store'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@/components/ui/sidebar'
import { SignOutDialog } from '@/components/sign-out-dialog'

/** Initials instead of a photo: no stock-photo clichés, no fake avatars. */
export function NavUser() {
  const { t } = useI18n()
  const person = useCurrentPerson()
  const signOut = useSessionStore((s) => s.signOut)
  const navigate = useNavigate()
  const { isMobile } = useSidebar()
  const [open, setOpen] = useDialogState()

  if (!person) return null

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton
                size="lg"
                className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              >
                <span
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold text-primary"
                  aria-hidden="true"
                >
                  {person.initials}
                </span>
                <span className="grid flex-1 text-start text-sm leading-tight">
                  <span className="truncate font-semibold">{person.name}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {t(`role.${person.role}`)}
                    {person.team ? ` · ${person.team}` : ''}
                  </span>
                </span>
                <span
                  className="ms-auto size-2 shrink-0 rounded-full bg-primary"
                  aria-hidden="true"
                />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
              side={isMobile ? 'bottom' : 'right'}
              align="end"
              sideOffset={4}
            >
              <DropdownMenuLabel className="p-0 font-normal">
                <span className="flex items-center gap-2 px-1 py-1.5 text-start text-sm">
                  <span
                    className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold text-primary"
                    aria-hidden="true"
                  >
                    {person.initials}
                  </span>
                  <span className="grid flex-1 text-start text-sm leading-tight">
                    <span className="truncate font-semibold">{person.name}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {person.email}
                    </span>
                  </span>
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem asChild>
                  <Link to="/settings">
                    <Settings aria-hidden="true" />
                    {t('nav.settings')}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/help">
                    <LifeBuoy aria-hidden="true" />
                    {t('nav.help')}
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => {
                  signOut()
                  navigate({ to: '/sign-in' })
                }}
              >
                <LogOut aria-hidden="true" />
                {t('nav.signOut')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      <SignOutDialog open={!!open} onOpenChange={setOpen} />
    </>
  )
}
