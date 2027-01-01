import { useCallback, useMemo, useState } from 'react'
import { assignedNow, useAssigned } from '../../../config/place-assignments'
import { useRouterState } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { v2Role, type V2Role } from '../../../config/nav-v2'
import type { NavItem } from '../../../config/sidebar-modules'
import { useSecureNavItems } from '../../../hooks/useSecureNavItems'
import { useAppStore } from '../../../stores/app.store'
import { useAuthStore } from '../../../stores/auth.store'
import { find, type Found, type ServerRows } from './find'
import { academics } from './modules/academics'
import { finance } from './modules/finance'
import { people } from './modules/people'
import { settings } from './modules/settings'
import { GAVE_WAY, placesFor, type PlaceEntry } from './places'
import { readRecent, rememberRecent } from './recent'
import { createSearchRegistry, type Entry } from './registry'
import type { RecordKind, SearchHit } from './types'

const registry = createSearchRegistry([academics, people, finance, settings])

const NONE: NavItem[] = []
const gates = new Map<string, { items: NavItem[]; places: Map<string, PlaceEntry>; entries: Map<string, Entry> }>()

/** Everything a role could find, as nav items, so one ABAC rule decides here and in the sidebar. One stable array a role. */
function gatesFor(role: V2Role) {
  // A person's assignments add places, so they are part of the key.
  const key = `${role}|${assignedNow().join()}`
  let gate = gates.get(key)
  if (!gate) {
    const places = new Map(placesFor(role).map((p) => [`page:${p.place.id}`, p]))
    const entries = new Map(registry.entries(role).map((e) => [`${e.kind}:${e.id}`, e]))
    const items: NavItem[] = [
      ...[...places].map(([id, { place }]) => ({ id, label: id, icon: place.icon, href: place.href, permission: place.permission, requiresActiveSchool: place.requiresActiveSchool, requiresSchoolFeature: place.requiresSchoolFeature, requiresAcadFlag: place.requiresAcadFlag, requiresAnySwitch: place.requiresAnySwitch })),
      ...[...entries].map(([id, e]) => ({ id, label: id, icon: e.icon, href: e.href, permission: e.permission, tenantRoles: e.tenantRoles, visibleTo: e.visibleTo, requiresActiveSchool: e.requiresActiveSchool, requiresSchoolFeature: e.requiresSchoolFeature, requiresAcadFlag: e.requiresAcadFlag, requiresAnySwitch: e.requiresAnySwitch })),
    ]
    gate = { items, places, entries }
    gates.set(key, gate)
  }
  return gate
}

/** The part of an entry that a query is matched against. */
const named = (key: string, { kind, title, href, icon, words }: Entry, t: (key: string) => string): SearchHit => ({ key, kind, title: t(title), href, icon, words: words ? t(words).split(', ') : undefined })

export interface SearchIndex {
  /** Every place, setting and thing to do this person may open. */
  entries: SearchHit[]
  /** The place that gave way in the dock, first before typing (DK-15). */
  first: SearchHit | null
  /** The usual jobs, at most three. */
  jobs: SearchHit[]
  /** The records opened from search at this school, newest first. */
  recent: SearchHit[]
  /** Call with a record's row when it is opened. */
  remember: (hit: SearchHit) => void
  /** The list this page is, for "In invoices". */
  scope: { source: RecordKind; label: string } | null
  /**
   * What a query finds: this person's places, settings and things to do,
   * together with the rows the server sent for it.
   */
  find: (query: string, server?: ServerRows) => Found
}

export function useSearchIndex(): SearchIndex {
  const { t } = useTranslation(['nav', 'settings'])
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  useAssigned()
  const role = v2Role(user, schoolId)
  const gate = role ? gatesFor(role) : null
  const allowed = useSecureNavItems(gate?.items ?? NONE)

  const found = useMemo(() => {
    const byKey = new Map<string, SearchHit>()
    if (!role || !gate) return { entries: [], first: null, jobs: [], closed: [] }
    for (const { id: key } of allowed) {
      const at = gate.places.get(key)
      if (at) {
        byKey.set(key, { key, kind: 'page', title: t(`phoneTabs.${at.place.labelKey}`), detail: at.within && t(`search.module.${at.within}`), href: at.place.href, icon: at.place.icon })
        continue
      }
      const e = gate.entries.get(key)!
      byKey.set(key, {
        ...named(key, e, t),
        detail: e.kind !== 'setting' ? t(`search.module.${e.module}`) : e.under ? t('search.settingUnder', { page: t(e.under) }) : t('search.module.settings'),
        say: e.say && t(e.say),
        next: e.next ? { label: t(e.next), href: e.href } : undefined,
      })
    }
    // "Bill students" is both a place and a thing to do; one row is enough, and the thing to do says more.
    const all = [...byKey.values()]
    const jobs = new Set(all.filter((h) => h.kind === 'action').map((h) => h.title))
    const gave = GAVE_WAY[role]
    const place = gave && byKey.get(`page:${gave.id}`)
    return {
      entries: all.filter((h) => h.kind !== 'page' || !jobs.has(h.title)),
      first: place ? { ...place, icon: gave.icon ?? place.icon, ...(gave.line && { detail: t(gave.line) }) } : null,
      jobs: registry.usual(role).flatMap((e) => byKey.get(`${e.kind}:${e.id}`) ?? []).slice(0, 3),
      closed: registry.closed(role).map((e) => named(e.id, e, t)),
    }
  }, [role, gate, allowed, t])

  const [opened, setOpened] = useState(0)
  // `opened` counts the rows remembered here: the store is read again after each.
  // An expired sign-in that no signal can check must not list names to whoever holds the device.
  const unchecked = useAuthStore((s) => s.sessionUnchecked)
  const recent = useMemo(() => (opened >= 0 && !unchecked ? readRecent(schoolId) : []), [schoolId, opened, unchecked])
  const remember = useCallback(
    (hit: SearchHit) => {
      rememberRecent(schoolId, hit)
      setOpened((n) => n + 1)
    },
    [schoolId],
  )

  const { closed, ...open } = found
  const list = registry.listAt(pathname)
  return {
    ...open,
    recent,
    remember,
    scope: useMemo(() => (list ? { source: list.source, label: t(list.label) } : null), [list, t]),
    find: useCallback((query: string, server?: ServerRows) => find(query, { entries: found.entries, recent, closed }, server), [found.entries, recent, closed]),
  }
}
