/**
 * The places a role can go, from the frame's own list (config/nav-v2), so
 * search never offers a place that the dock and the sidebar don't draw.
 */
import { Banknote, type LucideIcon } from 'lucide-react'
import { modulePlaces, rolePlaces, type V2Place, type V2Role } from '../../../config/nav-v2'
import type { SidebarModule } from '../../../config/sidebar-modules'

export interface PlaceEntry {
  place: V2Place
  /** The module it sits in; absent for a place that is a module, and for Today, Calendar and Settings. */
  within?: SidebarModule
}

const MODULE_PATHS: readonly SidebarModule[] = ['academics', 'people', 'finance']

/** Every place of a role, once each: its own, then those of its modules. */
export function placesFor(role: V2Role): PlaceEntry[] {
  const own = rolePlaces(role)
  const out = new Map<string, PlaceEntry>()
  const add = (place: V2Place) => {
    // A module's overview is the module itself.
    if (out.has(place.id) || place.id.endsWith('-overview')) return
    out.set(place.id, { place, within: place.module ? undefined : MODULE_PATHS.find((m) => place.href.startsWith(`/${m}`)) })
  }
  const mine = [...own.dock, ...own.more, ...own.last]
  mine.forEach(add)
  for (const { module } of mine) {
    if (!module) continue
    const { dock, more } = modulePlaces(module, role)
    // Search offers both halves of a choice; each is held by its own switch.
    dock.flatMap((p) => (p.or ? [p, p.or] : [p])).forEach(add)
    more.forEach(add)
  }
  return [...out.values()]
}

/**
 * The place a role's phone dock has no room for comes first in search, before
 * anything is typed (DK-15). `line` says what is in it; without one it is named
 * by its module, as every place is.
 */
export const GAVE_WAY: Partial<Record<V2Role, { id: string; icon?: LucideIcon; line?: string }>> = {
  admin: { id: 'calendar', line: 'search.about.calendar' },
  principal: { id: 'finance', line: 'search.about.finance' },
  accountant: { id: 'payments', icon: Banknote, line: 'search.about.payments' },
}
