/**
 * The shell keeps a small auth snapshot (user id, tenant, global role) in
 * localStorage so the route guard can pass on a reload before Cognito answers.
 * It used to be a cookie that rode every /api request.
 */
export const AUTH_STORAGE_KEY = 'edforge-auth'

export function clearPersistedAuth(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY)
  } catch {
    // storage unavailable: nothing to clear
  }
}

export function dropLegacyAuthCookie(): void {
  if (typeof document === 'undefined') return
  if (document.cookie.split(';').some((c) => c.trim().startsWith(`${AUTH_STORAGE_KEY}=`))) {
    document.cookie = `${AUTH_STORAGE_KEY}=; path=/; max-age=0`
  }
}
