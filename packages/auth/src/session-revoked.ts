/**
 * Every app's API client sends a 401 through `onUnauthorized`: the same cleanup the shell does.
 * The server answers a revoked session with 401 "Session has been revoked" and no `code`
 * (Platform Core S9), so the login page can say why; any other 401 is an expired or invalid token.
 */
import { signOut } from 'aws-amplify/auth'
import { purgeUserScopedStorage } from '@edforge/config/user-storage'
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

/** Clears the auth snapshot, signs out of Cognito and goes to the login page, unless already there. */
export async function onUnauthorized(err: unknown): Promise<void> {
  if (signingOut || typeof window === 'undefined') return
  signingOut = true
  const onLogin = window.location.pathname === '/login'
  try {
    sessionStorage.setItem('edforge-session-invalidated', 'true')
    clearPersistedAuth()
    // A revoked session (this device was signed out elsewhere) takes its drafts with it;
    // an expired one keeps them, owner-stamped, for the same person signing back in (S1-10).
    purgeUserScopedStorage({ keepDrafts: !isSessionRevokedError(err) })
    await signOut()
  } catch (error) {
    console.warn('[auth] sign-out after a 401 failed', error)
  } finally {
    if (onLogin) signingOut = false
    else window.location.href = isSessionRevokedError(err) ? `/login?reason=${SESSION_REVOKED_REASON}` : '/login'
  }
}
