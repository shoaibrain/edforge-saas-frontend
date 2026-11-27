import type { LoginHistoryEntry } from '@/services/users.service'

export type SignInFailure = 'wrongPassword' | 'wrongCode' | 'tooManyAttempts' | 'accountDisabled' | 'twoStepRequired' | 'blocked' | 'other'

/**
 * Why a sign-in didn't complete, in words the page owns. The server's
 * `failureReason` is free text, so it is read for a few known shapes and
 * never shown as it is.
 */
export function signInFailureKey(entry: Pick<LoginHistoryEntry, 'status' | 'failureReason'>): SignInFailure {
  const reason = (entry.failureReason ?? '').toLowerCase()
  if (/two.?step|two.?factor|multi.?factor|\bmfa\b/.test(reason) && /requir/.test(reason)) return 'twoStepRequired'
  if (/attempt|too many|throttl|rate/.test(reason)) return 'tooManyAttempts'
  if (/disabled|deactivat|suspend/.test(reason)) return 'accountDisabled'
  if (/code|totp|otp|mfa/.test(reason)) return 'wrongCode'
  if (/password|credential|not authorized|notauthorized/.test(reason)) return 'wrongPassword'
  if (entry.status === 'blocked') return 'blocked'
  return 'other'
}
