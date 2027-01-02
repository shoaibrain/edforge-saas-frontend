/**
 * Auth Service
 * 
 * Provides authentication operations using AWS Amplify v6.
 * Handles login, logout, token management, and session state.
 */

import {
  signIn,
  confirmSignIn,
  signInWithRedirect,
  signOut,
  fetchAuthSession,
  getCurrentUser,
  resetPassword,
  confirmResetPassword,
  updatePassword,
  setUpTOTP,
  verifyTOTPSetup,
  updateMFAPreference,
  fetchMFAPreference,
} from 'aws-amplify/auth'
import { Hub } from 'aws-amplify/utils'
import type { CognitoIdTokenPayload, AuthSession, AuthState } from './types'
import { getAuthConfig } from './config'

/**
 * Initiates OAuth login flow by redirecting to Cognito Hosted UI
 */
export async function login(): Promise<void> {
  await signInWithRedirect()
}

/**
 * Signs in directly with username/password via Cognito's InitiateAuth API.
 * No redirect — tokens are returned inline.
 */
export async function signInDirect(username: string, password: string) {
  return await signIn({ username, password })
}

/**
 * Completes the NEW_PASSWORD_REQUIRED challenge.
 * Must be called after signInDirect returns the challenge step.
 * Amplify v6 tracks the pending sign-in session internally.
 */
export async function completeNewPassword(newPassword: string) {
  return await confirmSignIn({ challengeResponse: newPassword })
}

/** Answers the CONFIRM_SIGN_IN_WITH_TOTP_CODE step with the code from the authenticator app. */
export async function confirmTotpCode(code: string) {
  return await confirmSignIn({ challengeResponse: code })
}

export type MfaCodeError = 'wrongCode' | 'usedCode' | 'signInExpired' | 'tooManyTries'

/**
 * What went wrong with a TOTP code, from the Cognito error Amplify throws, or
 * undefined for anything else. A code used once is refused again inside its
 * 30-second window; the sign-in challenge itself lasts three minutes.
 */
export function mfaCodeErrorOf(err: unknown): MfaCodeError | undefined {
  const { name, message } = (err ?? {}) as { name?: string; message?: string }
  if (name === 'CodeMismatchException' || name === 'EnableSoftwareTokenMFAException') return 'wrongCode'
  if (name === 'ExpiredCodeException') return 'usedCode'
  if (name === 'LimitExceededException' || name === 'TooManyRequestsException' || name === 'TooManyFailedAttemptsException') return 'tooManyTries'
  if (name === 'NotAuthorizedException' && /session/i.test(message ?? '')) return 'signInExpired'
  return undefined
}

/**
 * Signs this device out: revokes its refresh token and clears local tokens.
 * Other devices stay signed in; "sign out other devices" is the explicit
 * revoke-all on the security page.
 */
export async function logout(): Promise<void> {
  await signOut()
}

/**
 * Gets the current auth session with tokens
 * Returns null if not authenticated
 */
export async function getSession(): Promise<AuthSession | null> {
  try {
    const session = await fetchAuthSession()
    
    if (!session.tokens?.idToken || !session.tokens?.accessToken) {
      return null
    }

    const idToken = session.tokens.idToken.toString()
    const accessToken = session.tokens.accessToken.toString()
    
    // Calculate expiration from the token payload
    const payload = session.tokens.idToken.payload as unknown as CognitoIdTokenPayload
    const expiresAt = payload.exp * 1000 // Convert to milliseconds

    return {
      idToken,
      accessToken,
      expiresAt,
    }
  } catch (error) {
    console.error('Failed to get auth session:', error)
    return null
  }
}

/**
 * Gets the decoded ID token payload
 * Returns null if not authenticated
 */
export async function getIdTokenPayload(): Promise<CognitoIdTokenPayload | null> {
  try {
    const session = await fetchAuthSession()
    
    if (!session.tokens?.idToken) {
      return null
    }

    return session.tokens.idToken.payload as unknown as CognitoIdTokenPayload
  } catch (error) {
    console.error('Failed to get ID token payload:', error)
    return null
  }
}

/**
 * Gets the current ID token string for API authorization
 * Returns null if not authenticated
 */
export async function getIdToken(): Promise<string | null> {
  try {
    const session = await fetchAuthSession()
    return session.tokens?.idToken?.toString() ?? null
  } catch (error) {
    console.error('Failed to get ID token:', error)
    return null
  }
}

/**
 * Gets the current access token string
 * Returns null if not authenticated
 */
export async function getAccessToken(): Promise<string | null> {
  try {
    const session = await fetchAuthSession()
    return session.tokens?.accessToken?.toString() ?? null
  } catch (error) {
    console.error('Failed to get access token:', error)
    return null
  }
}

// Amplify's own list of failures that end a session: it clears the tokens for these and no others.
const SESSION_OVER = [
  'NotAuthorizedException',
  'TokenRevokedException',
  'UserNotFoundException',
  'PasswordResetRequiredException',
  'UserNotConfirmedException',
  'RefreshTokenReuseException',
]

function isSessionOver(error: unknown): boolean {
  const name = (error as { name?: string } | undefined)?.name ?? ''
  return SESSION_OVER.some((over) => name.startsWith(over))
}

/**
 * Whether the session opens. `unreachable`: it could not be renewed only because
 * Cognito was out of reach (no signal, or busy), and the tokens are still on the device.
 */
export async function checkSession(opts: { renew?: boolean } = {}): Promise<'valid' | 'unreachable' | 'signed-out'> {
  try {
    const session = await fetchAuthSession({ forceRefresh: opts.renew })
    return session.tokens?.idToken ? 'valid' : 'signed-out'
  } catch (error) {
    return isSessionOver(error) ? 'signed-out' : 'unreachable'
  }
}

/**
 * Checks if the current session is valid and not expired
 */
export async function isAuthenticated(): Promise<boolean> {
  try {
    const session = await fetchAuthSession()
    return !!session.tokens?.idToken
  } catch {
    return false
  }
}

/**
 * Forces a token refresh
 * Amplify automatically refreshes tokens, but this can be used to force it
 */
export async function refreshSession(): Promise<AuthSession | null> {
  try {
    const session = await fetchAuthSession({ forceRefresh: true })
    
    if (!session.tokens?.idToken || !session.tokens?.accessToken) {
      return null
    }

    const idToken = session.tokens.idToken.toString()
    const accessToken = session.tokens.accessToken.toString()
    const payload = session.tokens.idToken.payload as unknown as CognitoIdTokenPayload
    const expiresAt = payload.exp * 1000

    return {
      idToken,
      accessToken,
      expiresAt,
    }
  } catch (error) {
    console.error('Failed to refresh session:', error)
    return null
  }
}

/**
 * Gets the currently authenticated user's basic info
 */
export async function getAuthenticatedUser(): Promise<{
  username: string
  userId: string
} | null> {
  try {
    const user = await getCurrentUser()
    return {
      username: user.username,
      userId: user.userId,
    }
  } catch {
    return null
  }
}

/**
 * Subscribe to auth state changes
 * Returns an unsubscribe function
 * 
 * @example
 * ```typescript
 * const unsubscribe = subscribeToAuthChanges((event) => {
 *   if (event === 'signedIn') {
 *     // Handle sign in
 *   } else if (event === 'signedOut') {
 *     // Handle sign out
 *   }
 * })
 * 
 * // Later: unsubscribe()
 * ```
 */
export function subscribeToAuthChanges(
  callback: (event: 'signedIn' | 'signedOut' | 'tokenRefresh' | 'tokenRefresh_failure' | 'tokenRefresh_unreachable') => void
): () => void {
  const hubListener = Hub.listen('auth', ({ payload }) => {
    switch (payload.event) {
      case 'signedIn':
        callback('signedIn')
        break
      case 'signedOut':
        callback('signedOut')
        break
      case 'tokenRefresh':
        callback('tokenRefresh')
        break
      case 'tokenRefresh_failure':
        // Amplify reports every failed renewal; a lost connection is not the end of the session.
        callback(isSessionOver(payload.data?.error) ? 'tokenRefresh_failure' : 'tokenRefresh_unreachable')
        break
    }
  })

  return hubListener
}

/**
 * Initiates an in-app password reset by asking Cognito to email a verification code.
 * Errors (including UserNotFoundException) are re-thrown unchanged so callers can
 * decide policy — the LoginPage flow masks UserNotFoundException to avoid leaking
 * account existence.
 */
export async function forgotPassword(username: string) {
  return await resetPassword({ username })
}

/**
 * Completes the in-app password reset using the code Cognito emailed.
 * Cognito enforces the pool's password policy on `newPassword`.
 */
export async function confirmForgotPassword(
  username: string,
  confirmationCode: string,
  newPassword: string,
) {
  return await confirmResetPassword({ username, confirmationCode, newPassword })
}

/**
 * Returns the Cognito Hosted UI forgot-password URL.
 * Returns null if Cognito is not configured.
 */
export function getForgotPasswordUrl(): string | null {
  const config = getAuthConfig()
  if (!config) return null
  const redirectUri = encodeURIComponent(config.redirectSignIn)
  return `https://${config.domain}/forgotPassword?client_id=${config.userPoolClientId}&redirect_uri=${redirectUri}&response_type=code&scope=${encodeURIComponent(config.scopes.join(' '))}`
}

/**
 * Handle the OAuth callback after redirect from Cognito
 * This should be called on the callback page/route
 */
export async function handleAuthCallback(): Promise<AuthState> {
  try {
    // Amplify automatically handles the callback and exchanges the code for tokens
    // We just need to check if we're now authenticated
    const authenticated = await isAuthenticated()
    
    return {
      isAuthenticated: authenticated,
      isLoading: false,
      error: null,
    }
  } catch (error) {
    return {
      isAuthenticated: false,
      isLoading: false,
      error: error instanceof Error ? error.message : 'Authentication failed',
    }
  }
}

/**
 * Changes the signed-in user's password through Cognito. The server route is gone.
 * Callers branch on the thrown error's `name`: `NotAuthorizedException` (wrong current
 * password), `InvalidPasswordException` (policy), `LimitExceededException`.
 */
export async function changePassword(oldPassword: string, newPassword: string): Promise<void> {
  await updatePassword({ oldPassword, newPassword })
}

/** Starts TOTP setup: the shared secret and an `otpauth://` URI for an authenticator app. */
export async function startTotpSetup(accountName: string, issuer = 'EdForge'): Promise<{ secret: string; setupUri: string }> {
  const details = await setUpTOTP()
  return { secret: details.sharedSecret, setupUri: details.getSetupUri(issuer, accountName).toString() }
}

/** Verifies the first TOTP code and makes TOTP the preferred second factor. */
export async function confirmTotpSetup(code: string): Promise<void> {
  await verifyTOTPSetup({ code })
  await updateMFAPreference({ totp: 'PREFERRED' })
}

export async function disableTotp(): Promise<void> {
  await updateMFAPreference({ totp: 'DISABLED' })
}

export async function getMfaPreference(): Promise<{ enabled: string[]; preferred?: string }> {
  const pref = await fetchMFAPreference()
  return { enabled: pref.enabled ?? [], preferred: pref.preferred }
}
