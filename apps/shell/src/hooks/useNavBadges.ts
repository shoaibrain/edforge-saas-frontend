/**
 * The rail's and the sidebar's Needs you badges (P-4, S7-09), by nav item id.
 * The counts are the dock's (useDockCounts), read from the cache only: the
 * wide nav never adds a request. The places the person may open are the
 * dock's, through the same ABAC filter, so a badge lands where the dock puts
 * it. No badge on the lit item, and none on the Schools hub, where nothing
 * is lit.
 */
import { useMemo } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { useSecureNavGroups } from './useSecureNavItems'
import { useDockCounts } from './useDockCounts'
import { useMessagesUnread } from './useMessagesUnread'
import { dockNavGroups, wideBadges } from '../lib/persona-places'
import { isSchoolsHub } from '../components/schools/hub'
import type { ShellNav } from './useShellNav'
import type { NavItemGroup } from '../config/sidebar-modules'

const NONE: NavItemGroup[] = []

export function useNavBadges(nav: Pick<ShellNav, 'kind' | 'moduleId' | 'persona' | 'activeId'>): ReadonlyMap<string, number> {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const { kind, moduleId, persona, activeId } = nav
  const groups = useSecureNavGroups(persona ? dockNavGroups(persona) : NONE)
  const allowed = useMemo(() => new Set(groups.flatMap((g) => g.items.map((item) => item.id))), [groups])
  const counts = useDockCounts(persona, allowed, { cacheOnly: true })
  const hub = isSchoolsHub(pathname)
  const unread = useMessagesUnread()
  return useMemo(() => {
    if (hub) return new Map<string, number>()
    const badges = wideBadges({ kind, moduleId, persona }, counts, allowed)
    if (kind === 'places' && unread > 0) badges.set('messages', unread)
    if (activeId) badges.delete(activeId)
    return badges
  }, [hub, kind, moduleId, persona, counts, allowed, activeId, unread])
}

/** A badge's figure ("99+" past 99) and its item's name with that figure, for the dock and the sidebar. */
export function useBadgeWords() {
  const { t, i18n } = useTranslation('nav')
  return useMemo(() => {
    const figure = (n: number) => (n > 99 ? `${localDigits(99, i18n.language)}+` : localDigits(n, i18n.language))
    // The name starts with what the eye reads, place then figure (WCAG 2.5.3 label in name).
    return { figure, label: (label: string, n: number) => t('dock.needYou', { label, n: figure(n), count: n }) }
  }, [t, i18n.language])
}
