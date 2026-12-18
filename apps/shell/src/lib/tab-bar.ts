/**
 * Phone tab bar derivation (#711 PR-3). Pure, so the RBAC matrix is unit-tested.
 *
 * Tabs are Home plus the role's home-module items that survived the same ABAC
 * filter as the sidebar (useSecureNavGroups). Five slots at most, and the
 * portrait dock keeps the last one for the account circle (#752 UI-24): when
 * more items are visible, the last free slot becomes "More" and the rest move
 * to a sheet, so nothing a role can reach on desktop is lost on a phone.
 *
 * Also the dock's timing and its scroll rule (#756 §4.3, §4.4), pure so they
 * are unit-tested.
 */
import type { LucideIcon } from 'lucide-react'
import type { NavItem, NavItemGroup } from '../config/sidebar-modules'

export const MAX_TABS = 5

export interface TabItem {
  id: string
  label: string
  href: string
  icon: LucideIcon
}

export interface TabLayout {
  tabs: TabItem[]
  /** Items behind the More tab; empty when everything fits. */
  more: TabItem[]
}

function toTab(item: NavItem): TabItem | null {
  return item.href ? { id: item.id, label: item.label, href: item.href, icon: item.icon } : null
}

export function deriveTabs(home: TabItem, visibleGroups: NavItemGroup[], slots = MAX_TABS): TabLayout {
  const items = visibleGroups.flatMap((g) => g.items).map(toTab).filter((t): t is TabItem => t !== null)
  if (items.length <= slots - 1) return { tabs: [home, ...items], more: [] }
  const shown = items.slice(0, slots - 2)
  return { tabs: [home, ...shown], more: items.slice(slots - 2) }
}

function pathOf(href: string): string {
  return href.split('?')[0]
}

/** The tab (or More, as 'more') the current path belongs to; null when none. */
export function matchActiveTab(pathname: string, layout: TabLayout): string | null {
  if (pathname === '/' || pathname === '/home' || pathname.startsWith('/home/')) return 'home'
  const owns = (t: TabItem) => {
    const p = pathOf(t.href)
    return p !== '/home' && (pathname === p || pathname.startsWith(`${p}/`))
  }
  const best = [...layout.tabs, ...layout.more]
    .filter(owns)
    .sort((a, b) => pathOf(b.href).length - pathOf(a.href).length)[0]
  if (!best) return null
  return layout.tabs.includes(best) ? best.id : 'more'
}

/** The module remote a tab's route loads, for press-to-preload. */
export function remoteForPath(href: string): 'academics' | 'people' | 'finance' | null {
  const p = pathOf(href)
  if (p.startsWith('/academics')) return 'academics'
  if (p.startsWith('/people')) return 'people'
  if (p.startsWith('/finance')) return 'finance'
  return null
}

/** Press and hold opens the module switcher after this long. */
export const DOCK_HOLD_MS = 420
/** The dock ignores taps until the content has been still this long, so a tap that only stops a fling never lands on a tab. */
const DOCK_STILL_MS = 120
/** A tap on the dock counts only once the content has been still for DOCK_STILL_MS. */
export function dockTapAllowed(now: number, lastScrollAt: number): boolean {
  return now - lastScrollAt >= DOCK_STILL_MS
}

/** The round button becomes the page's primary action only when the page says that action has scrolled out of view. */
export function showContextAction(chrome: { chrome?: string; primaryAction?: unknown; primaryActionInView?: boolean } | null | undefined): boolean {
  return !!chrome && chrome.chrome === 'root' && !!chrome.primaryAction && chrome.primaryActionInView === false
}
