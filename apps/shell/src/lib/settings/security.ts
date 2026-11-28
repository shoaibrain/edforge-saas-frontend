import type { LoginHistoryEntry, UserSession } from '@/services/users.service'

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

/** Sessions on the same browser, system and kind of device, shown as one row. */
export interface DeviceGroup {
  key: string
  browser: string
  os: string
  deviceType: UserSession['deviceType']
  /** Newest first. */
  sessions: UserSession[]
  /** The session in this browser. It is always a row of its own. */
  isCurrent: boolean
  lastActivityAt: string
  location?: string
}

const norm = (s: string | undefined) => (s ?? '').trim().toLowerCase()
const time = (iso: string) => {
  const ms = Date.parse(iso)
  return Number.isNaN(ms) ? 0 : ms
}

/**
 * One row per browser + system + device kind, so seven sign-ins from the
 * same laptop read as one line with a count. This device stays a row of its
 * own and comes first (it can't be signed out from here); the rest follow by
 * last activity, newest first.
 */
export function groupSessions(sessions: readonly UserSession[]): DeviceGroup[] {
  const byNewest = [...sessions].sort((a, b) => time(b.lastActivityAt) - time(a.lastActivityAt))
  const groups = new Map<string, DeviceGroup>()
  for (const s of byNewest) {
    // This device stands alone; so does a session whose browser and system are unknown,
    // so unrelated devices never fold into one bulk sign-out.
    const unknown = !norm(s.browser) && !norm(s.os)
    const key = s.isCurrent || unknown ? `one:${s.sessionId}` : [norm(s.browser), norm(s.os), s.deviceType].join('|')
    const group = groups.get(key)
    if (group) {
      group.sessions.push(s)
      continue
    }
    groups.set(key, {
      key,
      browser: s.browser,
      os: s.os,
      deviceType: s.deviceType,
      sessions: [s],
      isCurrent: s.isCurrent,
      lastActivityAt: s.lastActivityAt,
      location: s.location,
    })
  }
  const list = [...groups.values()]
  return [...list.filter((g) => g.isCurrent), ...list.filter((g) => !g.isCurrent)]
}

export type ProtectionStatus = 'checking' | 'unknown' | 'protected' | 'needsTwoStep'

/**
 * What the status header can honestly say. Two-step is read from Cognito;
 * when that read fails the header says so instead of guessing either way.
 */
export function protectionStatus(mfa: { isPending: boolean; isError: boolean; twoStepOn: boolean | undefined }): ProtectionStatus {
  if (mfa.isError) return 'unknown'
  if (mfa.isPending || mfa.twoStepOn === undefined) return 'checking'
  return mfa.twoStepOn ? 'protected' : 'needsTwoStep'
}
