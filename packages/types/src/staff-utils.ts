/**
 * The sign-in states that count as "can't sign in" (W2-E1, S3-15): no login,
 * invited and not signed in yet, or login turned off. The one rule for the
 * People lists, the roster counts, the phone badge and the summary figure.
 */
export const CANT_SIGN_IN_STATES = ['none', 'invited', 'disabled'] as const
export type CantSignInState = (typeof CANT_SIGN_IN_STATES)[number]

export function cantSignIn(login: string | null | undefined): boolean {
  return (CANT_SIGN_IN_STATES as readonly string[]).includes(login ?? '')
}

/**
 * Staff who can't sign in (no login, invited, login off), from
 * `GET /staff/summary` — only when the figure is exact.
 *
 * The summary counts every staff record, people who have left included, and
 * it has no access count per employment status. While anyone on it has left
 * (terminated, resigned, retired), its access counts can't say how many people
 * on staff can't sign in, so this answers undefined rather than a figure the
 * Staff list won't match (#777 QA bug 2). Undefined too when the summary has
 * no access counts.
 *
 * Servers since shoaibrain/edforge#1612 send `byAccessStatusScope: 'on_staff'`:
 * the access counts then cover people still on staff only, so the figure is
 * exact whoever has left.
 */
export const ENDED_EMPLOYMENT_STATUSES = ['terminated', 'resigned', 'retired'] as const

export interface StaffSummaryCounts {
  byEmploymentStatus?: Partial<Record<string, number>>
  byAccessStatus?: Partial<Record<'none' | 'invited' | 'active' | 'disabled', number>>
  /** `'on_staff'`: `byAccessStatus` leaves out people who have left. Absent on older servers. */
  byAccessStatusScope?: string
}

export function staffCantSignInFromSummary(summary: StaffSummaryCounts | null | undefined): number | undefined {
  const access = summary?.byAccessStatus
  if (!access) return undefined
  const count = CANT_SIGN_IN_STATES.reduce((sum, s) => sum + (access[s] ?? 0), 0)
  if (summary.byAccessStatusScope === 'on_staff') return count
  const byStatus = summary.byEmploymentStatus
  if (!byStatus) return undefined
  const left = ENDED_EMPLOYMENT_STATUSES.reduce((sum, s) => sum + (byStatus[s] ?? 0), 0)
  if (left > 0) return undefined
  return count
}
