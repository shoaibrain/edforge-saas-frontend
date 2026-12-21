/**
 * "Needs you" before typing (CommandBar card): sentences from the counts the
 * shell already holds for the dock and Today, read from the cache only, so
 * opening search costs no request. A count the person may not open is left
 * out (the dock's own ABAC places), and an unknown count says nothing.
 */
import { useMemo } from 'react'
import { ClipboardCheck, Coins, FileText, Send, UserX } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { useSecureNavGroups } from '../../hooks/useSecureNavItems'
import { useDockCounts } from '../../hooks/useDockCounts'
import { dockNavGroups, type DockCounts } from '../../lib/phone-dock'
import type { PhonePersona } from '../../lib/phone-persona'
import type { NavItemGroup } from '../../config/sidebar-modules'
import type { SearchHit } from '../../lib/global-search'

const NO_GROUPS: NavItemGroup[] = []

/** Count → its sentence, the place it opens and the place id that must be allowed. */
const NEEDS: readonly { count: keyof DockCounts; key: string; href: string; place: string; module: string; icon: SearchHit['icon'] }[] = [
  { count: 'classesNotMarked', key: 'classesNotMarked', href: '/academics/classrooms', place: 'academics:classes', module: 'academics', icon: ClipboardCheck },
  { count: 'staffCantSignIn', key: 'staffCantSignIn', href: '/people/staff', place: 'people:staff', module: 'people', icon: UserX },
  { count: 'examsToPublish', key: 'examsToPublish', href: '/academics/exams', place: 'academics:exams', module: 'academics', icon: Send },
  { count: 'accountsOverdue30', key: 'accountsOverdue30', href: '/finance/accounts', place: 'finance:accounts', module: 'finance', icon: Coins },
  { count: 'invoicesToIssue', key: 'invoicesToIssue', href: '/finance/invoices', place: 'finance:invoices', module: 'finance', icon: FileText },
]

export function useSearchNeeds(persona: PhonePersona | null, enabled: boolean): SearchHit[] {
  const { t, i18n } = useTranslation('nav')
  const groups = useSecureNavGroups(persona && enabled ? dockNavGroups(persona) : NO_GROUPS)
  const allowed = useMemo(() => new Set(groups.flatMap((g) => g.items.map((item) => item.id))), [groups])
  const counts = useDockCounts(enabled ? persona : null, allowed, { cacheOnly: true })
  return useMemo(() => {
    return NEEDS.flatMap((n) => {
      const c = counts[n.count]
      // The teacher's own classes come through the dock's teacher places, not the module's.
      const may = allowed.has(n.place) || allowed.has(n.module) || (n.count === 'classesNotMarked' && persona === 'teacher')
      if (!c || c <= 0 || !may) return []
      return [{
        key: `need:${n.key}`,
        kind: 'page' as const,
        title: t(`search.needs.${n.key}`, { count: c, n: localDigits(c, i18n.language) }),
        detail: t(`search.module.${n.module}`),
        href: n.href,
        icon: n.icon,
      }]
    })
  }, [counts, allowed, persona, t, i18n.language])
}
