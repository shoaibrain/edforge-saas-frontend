/**
 * What the tablet rail and the desktop sidebar draw (P-4): the persona's
 * places (Level 1), or, for the admin and the principal inside a module, the
 * module's own sidebar under "‹ Today" (Level 2). Settings is a module of its
 * own for everyone. Students, parents and anyone without a school keep their
 * role's home module.
 *
 * The model is a pure function of the route and the persona, so the lit-item
 * rules are unit-tested (`shellNavModel`); the hook adds the ABAC filter.
 */
import { useCallback, useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { useRouterState } from '@tanstack/react-router'
import {
  detectModuleFromPath,
  getHomeModuleForSchoolRole,
  getModuleConfig,
  isHomeModule,
  SETTINGS_WIDE_GROUPS,
  type NavItem,
  type NavItemGroup,
  type SidebarModule,
} from '../config/sidebar-modules'
import { familySidebarGroups, hasModuleLevel, moduleNavGroups, placeOwning, wideNavGroups } from '../lib/persona-places'
import { phonePersona, type PhonePersona } from '../lib/phone-persona'
import { useAuthStore } from '../stores/auth.store'
import { useAppStore } from '../stores/app.store'
import { useSecureNavGroups } from './useSecureNavItems'
import { activeNavItemId } from './useSidebarModule'
import type { UserIdentity } from '@edforge/types'

export interface ShellNavModel {
  /** `places`: the persona's Level 1. `module`: a module's sidebar under "‹ Today". */
  kind: 'places' | 'module'
  moduleId: SidebarModule
  persona: PhonePersona | null
  /** Draw "‹ Today" (back to Today) above the groups. */
  back: boolean
  groups: NavItemGroup[]
  /**
   * The persona's Level 1, drawn on every level (D-16): inside a module the
   * module opens in place, its pages (`groups`) under its own place. Empty
   * for students, parents and no school.
   */
  places: NavItemGroup[]
}

/** The rail's and the sidebar's model for a path, before the ABAC filter. */
export function shellNavModel(pathname: string, user: Pick<UserIdentity, 'globalRole' | 'assignments'> | null, schoolId: string | null): ShellNavModel {
  const persona = phonePersona(user, schoolId)
  const base = detectModuleFromPath(pathname)
  if (!persona) {
    // Students, parents, no school: their role's home module, as before P-4.
    const role = user && schoolId ? user.assignments[schoolId] ?? null : null
    const moduleId = base === 'home' ? getHomeModuleForSchoolRole(role) : base
    if (role === 'Parent' && (moduleId === 'home-parent' || moduleId === 'parent-portal' || moduleId === 'calendar')) {
      return { kind: 'module', moduleId: 'home-parent', persona, back: false, groups: familySidebarGroups('parent'), places: [] }
    }
    if (role === 'Student' && (moduleId === 'home-student' || moduleId === 'student-portal' || moduleId === 'calendar')) {
      return { kind: 'module', moduleId: 'home-student', persona, back: false, groups: familySidebarGroups('student'), places: [] }
    }
    return { kind: 'module', moduleId, persona, back: !isHomeModule(moduleId), groups: getModuleConfig(moduleId).groups, places: [] }
  }
  // Settings is Level 2 for everyone (P-4): You / This school / Organization, the activity log closing Organization.
  const places = wideNavGroups(persona)
  if (base === 'settings') return { kind: 'module', moduleId: base, persona, back: true, groups: SETTINGS_WIDE_GROUPS, places }
  // Calendar is one of the places (S7-11): Level 1 stays, with Calendar lit.
  const module = (base === 'academics' || base === 'finance' || base === 'people') && hasModuleLevel(persona)
  // The open module's pages are the dock's four (plus Finance's Fee setup), not the module's own long sidebar.
  if (module) return { kind: 'module', moduleId: base, persona, back: true, groups: moduleNavGroups(base), places }
  return { kind: 'places', moduleId: 'home', persona, back: false, groups: places, places }
}

/** The item a path lights: the longest place that owns it on Level 1, the module's own rules on Level 2. */
export function shellNavActiveId(model: Pick<ShellNavModel, 'kind' | 'groups'>, pathname: string, searchString = ''): string | null {
  if (model.kind === 'places') return placeOwning(pathname, model.groups.flatMap((g) => g.items))?.id ?? null
  return activeNavItemId(pathname, searchString, model.groups)
}

/** A nav item's name: its own `nav:` key, or `sidebar.<id>` with the config label as the fallback. */
export function useNavItemLabel(): (item: NavItem) => string {
  const { t } = useTranslation('nav')
  return useCallback((item: NavItem) => (item.labelKey ? t(item.labelKey) : t(`sidebar.${item.id}`, { defaultValue: item.label })), [t])
}

export interface ShellNav extends ShellNavModel {
  /** The lit item of `groups`. */
  activeId: string | null
  /** The place of `places` you are in: the lit place on Level 1, the open module's place inside it. */
  placeId: string | null
}

/** The place a model sits in: Level 1's lit place, or the open module's own place when the persona has one. */
function shellNavPlaceId(model: Pick<ShellNavModel, 'kind' | 'moduleId' | 'places'>, activeId: string | null): string | null {
  if (model.kind === 'places') return activeId
  return model.places.some((g) => g.items.some((i) => i.id === model.moduleId)) ? model.moduleId : null
}

export function useShellNav(): ShellNav {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const searchString = useRouterState({ select: (s) => s.location.searchStr })
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const model = useMemo(() => shellNavModel(pathname, user, schoolId), [pathname, user, schoolId])
  const groups = useSecureNavGroups(model.groups)
  const places = useSecureNavGroups(model.places)
  return useMemo(() => {
    const filtered = { ...model, groups, places }
    const activeId = shellNavActiveId(filtered, pathname, searchString.replace(/^\?/, ''))
    return { ...filtered, activeId, placeId: shellNavPlaceId(filtered, activeId) }
  }, [model, groups, places, pathname, searchString])
}
