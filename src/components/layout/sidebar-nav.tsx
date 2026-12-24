import {
  FolderKanban,
  Home,
  LayoutGrid,
  LifeBuoy,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useI18n } from '@/i18n'
import { useSessionStore, useCurrentPerson } from '@/stores/session-store'
import { roleCan, type Capability } from '@/domain/policy'

export interface NavItemDef {
  key: string
  label: string
  to: string
  icon: LucideIcon
  badge?: string
}

export interface NavGroupDef {
  key: string
  label: string
  items: NavItemDef[]
}

/**
 * Navigation is built from what the signed-in person may actually do, so a
 * person never sees a link to a page they cannot use.
 */
export function useNavGroups(): NavGroupDef[] {
  const { t } = useI18n()
  const person = useCurrentPerson()
  const cases = useSessionStore((s) => s.cases)
  const notifications = useSessionStore((s) => s.notifications)

  const waiting = person ? cases.filter((c) => c.waitingOnId === person.id).length : 0
  const unread = person
    ? notifications.filter((n) => n.personId === person.id && !n.read).length
    : 0

  const can = (cap: Capability) => (person ? roleCan(person.role, cap) : false)

  const work: NavItemDef[] = [
    { key: 'home', label: t('nav.home'), to: '/home', icon: Home },
    {
      key: 'cases',
      label: t('nav.cases'),
      to: '/cases',
      icon: FolderKanban,
      badge: waiting > 0 ? String(waiting) : undefined,
    },
  ]
  if (can('view_portfolio')) {
    work.push({
      key: 'portfolio',
      label: t('nav.portfolio'),
      to: '/portfolio',
      icon: LayoutGrid,
    })
  }

  const company: NavItemDef[] = []
  if (can('invite_people')) {
    company.push({ key: 'team', label: t('nav.team'), to: '/admin/team', icon: Users })
  }
  if (can('view_security_checkup')) {
    company.push({
      key: 'security',
      label: t('nav.security'),
      to: '/admin/security',
      icon: ShieldCheck,
    })
  }
  if (can('read_audit')) {
    company.push({
      key: 'audit',
      label: t('nav.audit'),
      to: '/admin/audit',
      icon: ScrollText,
    })
  }

  const account: NavItemDef[] = [
    { key: 'help', label: t('nav.help'), to: '/help', icon: LifeBuoy },
    {
      key: 'settings',
      label: t('nav.settings'),
      to: '/settings',
      icon: Settings,
      badge: unread > 0 ? String(unread) : undefined,
    },
  ]

  const groups: NavGroupDef[] = [
    { key: 'work', label: t('nav.sectionWork'), items: work },
  ]
  if (company.length) {
    groups.push({ key: 'company', label: t('nav.sectionCompany'), items: company })
  }
  groups.push({ key: 'account', label: t('nav.sectionAccount'), items: account })

  return groups
}
