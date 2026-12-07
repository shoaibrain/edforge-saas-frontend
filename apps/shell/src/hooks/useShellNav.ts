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
import { hasModuleLevel, placeOwning, wideNavGroups } from '../lib/persona-places'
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
}

/** The rail's and the sidebar's model for a path, before the ABAC filter. */
export function shellNavModel(pathname: string, user: Pick<UserIdentity, 'globalRole' | 'assignments'> | null, schoolId: string | null): ShellNavModel {
  const persona = phonePersona(user, schoolId)
  const base = detectModuleFromPath(pathname)
  if (!persona) {
    // Students, parents, no school: their role's home module, as before P-4.
    const role = user && schoolId ? user.assignments[schoolId] ?? null : null
    const moduleId = base === 'home' ? getHomeModuleForSchoolRole(role) : base
    return { kind: 'module', moduleId, persona, back: !isHomeModule(moduleId), groups: getModuleConfig(moduleId).groups }
  }
  // Settings is Level 2 for everyone (P-4): You / This school / Organization, the activity log closing Organization.
  if (base === 'settings') return { kind: 'module', moduleId: base, persona, back: true, groups: SETTINGS_WIDE_GROUPS }
  // Calendar is one of the places (S7-11): Level 1 stays, with Calendar lit.
  const module = (base === 'academics' || base === 'finance' || base === 'people') && hasModuleLevel(persona)
  if (module) return { kind: 'module', moduleId: base, persona, back: true, groups: getModuleConfig(base).groups }
  return { kind: 'places', moduleId: 'home', persona, back: false, groups: wideNavGroups(persona) }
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
  activeId: string | null
}

export function useShellNav(): ShellNav {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const searchString = useRouterState({ select: (s) => s.location.searchStr })
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const model = useMemo(() => shellNavModel(pathname, user, schoolId), [pathname, user, schoolId])
  const groups = useSecureNavGroups(model.groups)
  return useMemo(() => {
    const filtered = { ...model, groups }
    return { ...filtered, activeId: shellNavActiveId(filtered, pathname, searchString.replace(/^\?/, '')) }
  }, [model, groups, pathname, searchString])
}
