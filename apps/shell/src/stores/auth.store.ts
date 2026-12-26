/**
 * Auth Store
 *
 * Zustand store for authentication state management.
 * Integrates with AWS Cognito via @edforge/auth package.
 */

import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { UserIdentity, SchoolRole, RoleCategory } from '@edforge/types'
import { getRoleCategory } from '@edforge/types'
import {
  AUTH_STORAGE_KEY,
  beginSignOut,
  dropLegacyAuthCookie,
  getIdTokenPayload,
  isAuthenticated as checkIsAuthenticated,
  checkSession,
  logout as amplifyLogout,
  subscribeToAuthChanges,
  mapCognitoToUserIdentity,
  mapSchoolRoles,
  type CognitoIdTokenPayload,
  type SchoolAssignment,
} from '@edforge/auth'
import { purgeForeignDrafts, sendUnsentDrafts, setStorageOwnerSource } from '@edforge/config/user-storage'
import { revokeSession } from '../services/users.service'
import { useAppStore } from './app.store'
import { resetUserScopedState } from '../lib/user-scope'

// ============================================================================
// TYPES
// ============================================================================

export interface AuthStore {
  user: UserIdentity | null
  isAuthenticated: boolean
  isLoading: boolean
  /** The sign-in has expired and could not be checked (no signal): names kept on this device stay hidden. */
  sessionUnchecked: boolean
  error: string | null

  // Tenant info from Cognito claims
  tenantName: string | null
  tenantTier: string | null

  /** This sign-in's backend session row, from the register call. Never persisted. */
  sessionId: string | null

  // Actions
  initializeAuth: () => Promise<void>
  setUser: (user: UserIdentity, assignments?: SchoolAssignment[]) => void
  setSessionId: (sessionId: string | null) => void
  /**
   * This person's roll calls kept on the device and not sent, when sign-out
   * could not send them: the shell asks before signing out (S1-10).
   */
  unsentOnSignOut: number | null
  /** Sign out from the menu: send what is unsent first, and ask if any is left. */
  signOut: () => Promise<void>
  cancelSignOut: () => void
  /** `keepDrafts` for an expired session: the same person signing back in keeps them. */
  logout: (opts?: { keepDrafts?: boolean }) => Promise<void>
  setError: (error: string | null) => void

  // Helpers
  getUserSchools: () => string[]
  getUserRoleInSchool: (schoolId: string) => SchoolRole | null
}

/**
 * What survives a reload: enough for the route guard and the first queries.
 * Name, email and school roles come back from Cognito and /users/me.
 */
export interface PersistedAuth {
  isAuthenticated: boolean
  user: Pick<UserIdentity, 'id' | 'tenantId' | 'globalRole'> | null
}

function toPersistedAuth(state: Pick<AuthStore, 'isAuthenticated' | 'user'>): PersistedAuth {
  const { user } = state
  return {
    isAuthenticated: state.isAuthenticated,
    user: user ? { id: user.id, tenantId: user.tenantId, globalRole: user.globalRole } : null,
  }
}

function fromPersistedAuth(persisted: unknown): Pick<AuthStore, 'isAuthenticated' | 'user'> | null {
  const p = persisted as Partial<PersistedAuth> | null | undefined
  const u = p?.user
  if (!p?.isAuthenticated || !u?.id || !u.tenantId || !u.globalRole) return null
  return {
    isAuthenticated: true,
    user: { id: u.id, tenantId: u.tenantId, globalRole: u.globalRole, email: '', name: '', assignments: {} },
  }
}

const SIGN_OUT_REVOKE_TIMEOUT_MS = 5000

// Whose data the shared query cache holds. Survives a sign-out that does not
// reload the page, so a different person signing in next starts from nothing.
let cacheOwnerId: string | null = null

function claimUserScope(user: { id: string; tenantId: string }, restoredId: string | null | undefined): void {
  const previous = cacheOwnerId ?? restoredId ?? null
  if (previous && previous !== user.id) resetUserScopedState()
  // A draft another user or tenant left on this device is never theirs to see (S1-10).
  purgeForeignDrafts({ userId: user.id, tenantId: user.tenantId })
  cacheOwnerId = user.id
}

function releaseUserScope(opts: { keepDrafts?: boolean } = {}): Promise<unknown> {
  cacheOwnerId = null
  return resetUserScopedState(opts)
}

dropLegacyAuthCookie()

// ============================================================================
// STORE DEFINITION
// ============================================================================

export const useAuthStore = create<AuthStore>()(
  persist<AuthStore, [], [], PersistedAuth>(
    (set, get) => ({
      user: null,
      isAuthenticated: false,
      isLoading: false, // Start as false, will be set to true when initializeAuth is called
      sessionUnchecked: false,
      error: null,
      tenantName: null,
      tenantTier: null,
      sessionId: null,
      unsentOnSignOut: null,

      /**
       * Initialize authentication state on app load
       * Checks if user is already authenticated with Cognito
       * Includes debouncing to prevent concurrent initializations
       */
      initializeAuth: async () => {
        const currentState = get()

        // Check if session was invalidated by a 401 error
        // This flag persists until user explicitly clicks login button
        const sessionInvalidated = sessionStorage.getItem('edforge-session-invalidated')

        if (sessionInvalidated === 'true') {
          // Do NOT clear the flag here - it's cleared when user clicks login
          set({ isLoading: false })
          return
        }

        // Prevent multiple concurrent initializations
        if (currentState.isLoading) {
          return
        }

        try {
          set({ isLoading: true, error: null })

          // Check if user is authenticated with Cognito
          let authenticated = await checkIsAuthenticated()

          // An expired token cannot be renewed without a connection. That is not a sign-out:
          // keep the person signed in; the first read with signal renews it.
          if (!authenticated && get().isAuthenticated && get().user) {
            const session = await checkSession()
            if (session === 'unreachable') {
              set({ isLoading: false, sessionUnchecked: true })
              return
            }
            // The signal can come back between the two checks.
            authenticated = session === 'valid'
          }

          set({ sessionUnchecked: false })

          if (!authenticated) {
            set({
              user: null,
              isAuthenticated: false,
              isLoading: false,
              tenantName: null,
              tenantTier: null,
            })
            return
          }

          // Get the ID token payload with user claims
          const payload = await getIdTokenPayload()

          if (!payload) {
            set({
              user: null,
              isAuthenticated: false,
              isLoading: false,
              error: 'Failed to get user information',
            })
            return
          }

          // Extract tenant info from Cognito claims
          const tenantName = payload['custom:tenantName']
          const tenantTier = payload['custom:tenantTier']

          // For now, create user with empty assignments
          // Shell context will fetch assignments from API
          const user = mapCognitoToUserIdentity(payload as CognitoIdTokenPayload, [])
          claimUserScope(user, get().user?.id)

          set({
            user,
            isAuthenticated: true,
            isLoading: false,
            tenantName,
            tenantTier,
            error: null,
          })
        } catch (error) {
          console.error('[Auth] Initialization failed:', error)
          set({
            user: null,
            isAuthenticated: false,
            isLoading: false,
            error: error instanceof Error ? error.message : 'Authentication failed',
          })
        }
      },

      /**
       * Set the authenticated user with school assignments
       * Called after fetching assignments from the API
       */
      setUser: (user, assignments) => {
        if (assignments && assignments.length > 0) {
          // Update user with fetched assignments
          const updatedAssignments = assignments.reduce((acc, { schoolId, role }) => {
            acc[schoolId] = role
            return acc
          }, {} as Record<string, SchoolRole>)

          set({
            user: { ...user, assignments: updatedAssignments, schoolRoles: mapSchoolRoles(assignments) },
            isAuthenticated: true,
          })
        } else {
          set({ user, isAuthenticated: true })
        }
      },

      setSessionId: (sessionId) => {
        set({ sessionId })
      },

      /**
       * Sign this device out: end its session row on the server so other
       * devices' session lists drop it, then sign out of Cognito locally.
       * The server call is best-effort and never blocks signing out.
       */
      signOut: async () => {
        const unsent = await sendUnsentDrafts()
        if (unsent > 0) set({ unsentOnSignOut: unsent })
        else await get().logout()
      },

      cancelSignOut: () => {
        set({ unsentOnSignOut: null })
      },

      logout: async (opts = {}) => {
        beginSignOut()
        const { user, sessionId } = get()
        if (user && sessionId) {
          try {
            await revokeSession(user.id, sessionId, { timeout: SIGN_OUT_REVOKE_TIMEOUT_MS, meta: { gracefulDegradation: true } })
          } catch (error) {
            console.warn('[Auth] Could not end this session on the server:', error)
          }
        }
        try {
          await amplifyLogout()
        } catch (error) {
          console.error('Logout error:', error)
        } finally {
          set({
            user: null,
            isAuthenticated: false,
            isLoading: false,
            tenantName: null,
            tenantTier: null,
            sessionId: null,
            error: null,
            unsentOnSignOut: null,
          })
          // Next login must resolve the school fresh (default-school
          // preference first) and never inherit this session's context
          useAppStore.getState().clearSchoolContext()
          // The runtime caches go before the reload (S1-19); bounded, never throws.
          await releaseUserScope(opts)
          // Full page reload to clear all in-memory state and navigate to root
          window.location.href = '/'
        }
      },

      setError: (error) => {
        set({ error })
      },

      getUserSchools: () => {
        const { user } = get()
        if (!user) return []
        return Object.keys(user.assignments)
      },

      getUserRoleInSchool: (schoolId) => {
        const { user } = get()
        if (!user) return null
        return user.assignments[schoolId] ?? null
      },
    }),
    {
      name: AUTH_STORAGE_KEY,
      storage: createJSONStorage<PersistedAuth>(() => localStorage),
      partialize: toPersistedAuth,
      merge: (persisted, current) => ({ ...current, ...fromPersistedAuth(persisted) }),
    }
  )
)

// ============================================================================
// AUTH EVENT LISTENER
// ============================================================================

// Subscribe to Amplify auth events and update store accordingly
if (typeof window !== 'undefined') {
  subscribeToAuthChanges((event) => {
    // A renewal that could not reach Cognito, in an app already open: stay signed in, unchecked.
    if (event === 'tokenRefresh_unreachable') {
      useAuthStore.setState({ sessionUnchecked: true })
      return
    }
    const store = useAuthStore.getState()
    // Every event that reaches here is a settled answer about the session.
    if (store.sessionUnchecked) useAuthStore.setState({ sessionUnchecked: false })

    switch (event) {
      case 'signedIn':
        // Re-initialize auth to fetch user data
        store.initializeAuth()
        break
      case 'signedOut':
        // Clear the store
        useAuthStore.setState({
          user: null,
          isAuthenticated: false,
          tenantName: null,
          tenantTier: null,
          sessionId: null,
        })
        useAppStore.getState().clearSchoolContext()
        // Also the end of a session that expired (a 401): drafts stay, stamped with their owner.
        void releaseUserScope({ keepDrafts: true })
        break
      case 'tokenRefresh_failure':
        // Token refresh failed, logout the user; their unsent drafts stay for when they sign back in
        store.logout({ keepDrafts: true })
        break
    }
  })
}

// ============================================================================
// HELPER EXPORTS
// ============================================================================

/**
 * Helper to get role category for the current user in a specific school.
 * Used by navigation and UI components to determine what to render.
 */
export function getUserRoleCategory(
  user: UserIdentity | null,
  schoolId: string | null
): RoleCategory | null {
  if (!user) return null
  // TenantAdmin has implicit administrator access to all schools (even before any school is created)
  if (user.globalRole === 'TenantAdmin') return 'administrator'
  if (!schoolId) return null
  const role = user.assignments[schoolId]
  if (!role) return null
  return getRoleCategory(role)
}

// Drafts kept on the device name the user and tenant that wrote them (S1-10).
setStorageOwnerSource(() => {
  const user = useAuthStore.getState().user
  return user ? { userId: user.id, tenantId: user.tenantId } : null
})
