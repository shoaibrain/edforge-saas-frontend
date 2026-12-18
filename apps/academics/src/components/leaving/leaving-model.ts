/** Why a student leaves, in the school's words, and the Ed-Fi exit type each one sends. */
export const EXIT_PREFIX = 'uri://ed-fi.org/ExitWithdrawTypeDescriptor#'

export const LEAVE_REASONS = [
  { key: 'transfer', code: 'TransferredToOtherSchool' },
  { key: 'away', code: 'Migrated' },
  { key: 'finished', code: 'Graduated' },
  { key: 'stopped', code: 'DroppedOut' },
  { key: 'other', code: 'Other' },
] as const

export type LeaveReason = (typeof LEAVE_REASONS)[number]['key']

export const OVERRIDE_MIN = 10
export const OVERRIDE_MAX = 300

export const LEADER_ROLES = new Set(['TenantAdmin', 'Principal', 'VicePrincipal'])

/** The server's dues warning: 409 TRANSFER_CERTIFICATE_DUES_OUTSTANDING with meta { checked, balance? }. */
export interface DuesWarning {
  checked: boolean
  balance?: number
}

export function duesFrom(payload: Record<string, unknown>): DuesWarning {
  const meta = (payload.meta ?? {}) as { checked?: unknown; balance?: unknown }
  return { checked: meta.checked !== false, ...(typeof meta.balance === 'number' && { balance: meta.balance }) }
}

export function dayBefore(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}
