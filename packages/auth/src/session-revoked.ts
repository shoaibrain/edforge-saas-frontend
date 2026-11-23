/**
 * The server answers a revoked session with 401 "Session has been revoked" and no `code`
 * (Platform Core S9). Every app's API client sends the user through this one sign-out, so the
 * login page can say why.
 */
import { signOut } from 'aws-amplify/auth'
import { clearPersistedAuth } from './persisted-auth'

export const SESSION_REVOKED_REASON = 'revoked'

export function isSessionRevokedError(err: unknown): boolean {
  const res = (err as { response?: { status?: number; data?: { message?: unknown } } } | null)?.response
  if (res?.status !== 401) return false
  const message = res.data?.message
  return typeof message === 'string' && /session has been revoked/i.test(message)
}

let signingOut = false

/**
 * The user asked to sign out: this session's row is about to be revoked, so a
 * 401 that lands meanwhile is ours, not a revocation to report.
 */
export function beginSignOut(): void {
  signingOut = true
}

export function isSigningOut(): boolean {
  return signingOut
}

export async function onSessionRevoked(): Promise<void> {
  if (signingOut || typeof window === 'undefined') return
  signingOut = true
  try {
    sessionStorage.setItem('edforge-session-invalidated', 'true')
    clearPersistedAuth()
    await signOut()
  } catch (error) {
    console.warn('[auth] sign-out after a revoked session failed', error)
  } finally {
    window.location.href = `/login?reason=${SESSION_REVOKED_REASON}`
  }
}
