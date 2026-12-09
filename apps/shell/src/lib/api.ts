/**
 * API Client — Shell-specific wrapper
 *
 * Re-exports the shared @edforge/api-client (axios instance + typed helpers)
 * and registers shell-specific response interceptors:
 *   - 401: Clear auth state + redirect to /login
 *   - 403: Toast notification on write operations
 */

import { purgeUserScopedStorage } from '@edforge/config/user-storage'
import { toast } from 'sonner'
import { i18n } from '@edforge/i18n'
import { clearPersistedAuth, isSessionRevokedError, isSigningOut, SESSION_REVOKED_REASON } from '@edforge/auth'
import {
  API_BUSY_EVENT,
  BUSY_MESSAGE_KEY,
  api,
  apiGet,
  apiPost,
  apiPut,
  apiPatch,
  apiDelete,
} from '@edforge/api-client'
import type {
  ApiRequestMeta,
  ApiResponse,
  PaginatedResponse,
  ApiError,
  ExtraConfig,
  AxiosError,
  AxiosRequestConfig,
} from '@edforge/api-client'

// ============================================================================
// SHELL-SPECIFIC RESPONSE INTERCEPTORS
// ============================================================================

let isRedirecting = false

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const status = error.response?.status

    const meta = (error.config as AxiosRequestConfig & { meta?: ApiRequestMeta })?.meta

    // Handle authentication errors
    if (status === 401 && isSigningOut()) {
      return Promise.reject(error)
    }
    if (status === 401 && !isRedirecting) {
      const revoked = isSessionRevokedError(error)
      if (meta?.skipAuthRedirect && !revoked) {
        return Promise.reject(error)
      }
      // Read before clearing auth state: ProtectedLayout then navigates to /login on its own, and the
      // revoked redirect below must still run so the login page can say why.
      const alreadyOnLogin = window.location.pathname === '/login'

      // Import auth store and signOut dynamically to avoid circular dependency
      const { useAuthStore } = await import('../stores/auth.store')
      const { signOut } = await import('aws-amplify/auth')

      // Set a persistent flag to prevent initializeAuth from re-authenticating
      sessionStorage.setItem('edforge-session-invalidated', 'true')

      // Clear auth state synchronously
      useAuthStore.setState({
        user: null,
        isAuthenticated: false,
        isLoading: false,
        tenantName: null,
        tenantTier: null,
        error: 'Session expired. Please log in again.',
      })

      clearPersistedAuth()
      // A revoked session (this device was signed out elsewhere) takes its drafts with it;
      // an expired one keeps them for the same person signing back in (S1-10).
      purgeUserScopedStorage({ keepDrafts: !revoked })

      // Sign out from Cognito (local only)
      try {
        await signOut()
      } catch (signOutError) {
        console.warn('[API] Failed to sign out from Cognito:', signOutError)
      }

      if (alreadyOnLogin) {
        return Promise.reject(error)
      }

      isRedirecting = true
      console.warn('[API] Authentication error - redirecting to login')

      window.location.href = revoked ? `/login?reason=${SESSION_REVOKED_REASON}` : '/login'

      setTimeout(() => {
        isRedirecting = false
      }, 2000)
    }

    // Handle authorization errors
    if (status === 403 && !isRedirecting) {
      const errorData = error.response?.data as Record<string, unknown> | undefined
      const message = (errorData?.message as string) || 'You don\'t have permission to perform this action'
      const method = error.config?.method?.toUpperCase()

      if (!meta?.gracefulDegradation && method && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
        toast.error('Access Denied', { description: message })
      }
    }

    return Promise.reject(error)
  }
)

// A throttled read the client gave up on, or a throttled write: say so, once
// at a time, wherever the request came from (S1-12).
if (typeof window !== 'undefined') {
  window.addEventListener(API_BUSY_EVENT, () => {
    toast.error(String(i18n.t(`common:${BUSY_MESSAGE_KEY}`)), { id: API_BUSY_EVENT })
  })
}

// ============================================================================
// RE-EXPORTS — existing shell imports continue to work unchanged
// ============================================================================

export {
  api,
  apiGet,
  apiPost,
  apiPut,
  apiPatch,
  apiDelete,
}

export type {
  ApiRequestMeta,
  ApiResponse,
  PaginatedResponse,
  ApiError,
  ExtraConfig,
}
