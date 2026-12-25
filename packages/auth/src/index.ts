/**
 * @edforge/auth
 * 
 * AWS Cognito authentication library for the EdForge EMIS platform.
 * Provides Amplify configuration, auth service, and user mapping utilities.
 */

// Configuration
export { configureAmplify, getAuthConfig, isAmplifyConfigured } from './config'

// Auth service operations
export {
  login,
  signInDirect,
  completeNewPassword,
  confirmTotpCode,
  mfaCodeErrorOf,
  logout,
  getSession,
  getIdToken,
  getAccessToken,
  getIdTokenPayload,
  isAuthenticated,
  isSessionUnreachable,
  refreshSession,
  getAuthenticatedUser,
  subscribeToAuthChanges,
  handleAuthCallback,
  getForgotPasswordUrl,
  forgotPassword,
  confirmForgotPassword,
  changePassword,
  startTotpSetup,
  confirmTotpSetup,
  disableTotp,
  getMfaPreference,
} from './service'

export { beginSignOut, isSessionRevokedError, isSigningOut, onUnauthorized, SESSION_REVOKED_REASON } from './session-revoked'
export { AUTH_STORAGE_KEY, clearPersistedAuth, dropLegacyAuthCookie } from './persisted-auth'

// Email helpers for sign-in / password-reset forms
export { isValidEmail, normalizeEmail } from './email'

// User mapping utilities
export {
  mapCognitoToUserIdentity,
  mapCognitoToPartialUserIdentity,
  mapSchoolRoles,
  extractTenantInfo,
  isTenantAdmin,
} from './user-mapper'

// Types
export type { MfaCodeError } from './service'
export type {
  CognitoIdTokenPayload,
  SchoolAssignment,
  UserProfile,
  AuthConfig,
  AuthState,
  AuthSession,
} from './types'

