/**
 * Sidebar Module Detection Hook
 * 
 * Detects which sidebar module should be active based on the current route
 * AND the user's role in their active school context.
 * 
 * Role-Based Home Module Selection:
 * - Students see student portal navigation
 * - Parents see family portal navigation  
 * - Admins/Teachers see standard admin navigation
 * 
 * This enables a unified login experience where different user types
 * land on /home but see navigation appropriate to their role.
 */

import { useMemo, useSyncExternalStore } from 'react'
import { useRouter } from '@tanstack/react-router'
import {
  type SidebarModule,
  type ModuleConfig,
  detectModuleFromPath,
  getModuleConfig,
  getHomeModuleForSchoolRole,
  isHomeModule,
} from '../config/sidebar-modules'
import { useAuthStore } from '../stores/auth.store'
import { useAppStore } from '../stores/app.store'

export interface UseSidebarModuleReturn {
  /** Current active module ID */
  moduleId: SidebarModule
  
  /** Full module configuration */
  config: ModuleConfig
  
  /** Whether we're in a sub-module (not home) */
  isSubModule: boolean
  
  /** Back navigation info if in sub-module */
  backTo?: { path: string; label: string }
}

/**
 * Custom hook to get current pathname with guaranteed reactivity.
 * Uses useSyncExternalStore to subscribe to router state changes.
 */
export function usePathname(): string {
  const router = useRouter()
  
  return useSyncExternalStore(
    // Subscribe function
    (callback) => {
      return router.subscribe('onResolved', callback)
    },
    // Get snapshot
    () => router.state.location.pathname,
    // Get server snapshot
    () => router.state.location.pathname
  )
}

/**
 * Hook to detect and provide the current sidebar module based on route
 * and user role context.
 * 
 * When on home routes (/home, /), the module is determined by the user's
 * role in their active school:
 * - Student role → student home module
 * - Parent role → parent home module
 * - Other roles → standard admin home module
 */
export function useSidebarModule(): UseSidebarModuleReturn {
  // Use custom hook that guarantees reactivity on route changes
  const pathname = usePathname()
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)

  return useMemo(() => {
    // First, detect base module from path
    const baseModuleId = detectModuleFromPath(pathname)
    
    // If we're on a home route, determine the role-specific home module
    let moduleId: SidebarModule = baseModuleId
    
    if (baseModuleId === 'home' && user && activeSchoolId) {
      // Get the user's role in the active school
      const schoolRole = user.assignments[activeSchoolId]
      if (schoolRole) {
        moduleId = getHomeModuleForSchoolRole(schoolRole)
      }
    }
    
    const config = getModuleConfig(moduleId)
    
    // Consider all home module variants as "not a sub-module"
    const isSubModule = !isHomeModule(moduleId)

    return {
      moduleId,
      config,
      isSubModule,
      backTo: config.backTo,
    }
  }, [pathname, user, activeSchoolId])
}

/**
 * Custom hook to get current search params with guaranteed reactivity.
 */
function useSearchParams(): Record<string, unknown> {
  const router = useRouter()
  
  return useSyncExternalStore(
    (callback) => router.subscribe('onResolved', callback),
    () => router.state.location.search as Record<string, unknown>,
    () => router.state.location.search as Record<string, unknown>
  )
}

/**
 * Hook to get the active nav item ID based on current path
 * 
 * Matching priority:
 * 1. Exact path + query param match (e.g., /settings?tab=account)
 * 2. Exact path match (e.g., /academics/students)
 * 3. Prefix match for nested routes (e.g., /academics for /academics/students/123),
 *    where an item's `owns` route closer to the path wins (Accounts for a credit note)
 */
export function useActiveNavItem(): string | null {
  const pathname = usePathname()
  const search = useSearchParams()
  const { config } = useSidebarModule()

  return useMemo(() => {
    // TanStack Router's search is an object, convert to URLSearchParams string
    const searchString = new URLSearchParams(
      Object.entries(search).map(([k, v]) => [k, String(v)])
    ).toString()

    return activeNavItemId(pathname, searchString, config.groups)
  }, [pathname, search, config])
}

/**
 * The sidebar item a path lights. A screen pushed from a place lights that
 * place; a page reached by a link from a module's Overview (Curriculum,
 * Agreements, Credit notes, Fees billed twice: S2-15) lights the Overview,
 * because its path sits under the module root.
 *
 * Matching priority:
 * 1. Exact path + query param match (e.g., /settings?tab=account)
 * 2. Exact path match (e.g., /academics/students)
 * 3. Prefix match for nested routes (e.g., /academics for /academics/students/123),
 *    where an item's `owns` route closer to the path wins (Accounts for a credit note)
 */
export function activeNavItemId(pathname: string, searchString: string, groups: ModuleConfig['groups']): string | null {
  // Collect all items from all groups for multi-pass matching
  const allItems: { id: string; href: string; owns?: readonly string[] }[] = []
  for (const group of groups) {
    for (const item of group.items) {
      if (item.href) {
        allItems.push({ id: item.id, href: item.href, owns: item.owns })
      }
    }
  }

  // PASS 1: Check for exact query param matches (e.g., /settings?tab=account)
  for (const item of allItems) {
    if (item.href.includes('?')) {
      const [itemPath, itemQuery] = item.href.split('?')
      if (pathname === itemPath && searchString.includes(itemQuery)) {
        return item.id
      }
    }
  }

  // PASS 2: Check for exact path matches (most specific first)
  // Sort by href length descending to match most specific paths first
  const sortedItems = [...allItems]
    .filter(item => !item.href.includes('?'))
    .sort((a, b) => b.href.length - a.href.length)

  for (const item of sortedItems) {
    if (pathname === item.href) {
      return item.id
    }
  }

  // PASS 3: Check for prefix matches (for deeply nested routes)
  // Already sorted by length descending, so most specific prefix wins
  const prefix = sortedItems.find((item) => item.href !== '/home' && pathname.startsWith(item.href + '/'))
  let owner: { id: string; length: number } | null = null
  for (const item of sortedItems) {
    for (const route of item.owns ?? []) {
      if ((pathname === route || pathname.startsWith(route + '/')) && route.length > (owner?.length ?? prefix?.href.length ?? 0)) {
        owner = { id: item.id, length: route.length }
      }
    }
  }
  if (owner) return owner.id
  if (prefix) return prefix.id

  // Return null when no match found - this is expected when at /home
  // since "Home" is now handled by the unified HomeNavButton component
  return null
}
