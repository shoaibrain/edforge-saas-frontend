/**
 * Staff who can't sign in (no login, invited, login off), from
 * `GET /staff/summary` — only when the figure is exact.
 *
 * The summary counts every staff record, people who have left included, and
 * it has no access count per employment status. While anyone on it has left
 * (terminated, resigned, retired), its access counts can't say how many people
 * on staff can't sign in, so this answers undefined rather than a figure the
 * Staff list won't match (#777 QA bug 2; the backend ask is
 * shoaibrain/edforge#1612). Undefined too when the summary has no access counts.
 */
export const ENDED_EMPLOYMENT_STATUSES = ['terminated', 'resigned', 'retired'] as const

export interface StaffSummaryCounts {
  byEmploymentStatus?: Partial<Record<string, number>>
  byAccessStatus?: Partial<Record<'none' | 'invited' | 'active' | 'disabled', number>>
}

export function staffCantSignInFromSummary(summary: StaffSummaryCounts | null | undefined): number | undefined {
  const access = summary?.byAccessStatus
  if (!access) return undefined
  const byStatus = summary.byEmploymentStatus
  if (!byStatus) return undefined
  const left = ENDED_EMPLOYMENT_STATUSES.reduce((sum, s) => sum + (byStatus[s] ?? 0), 0)
  if (left > 0) return undefined
  return (access.none ?? 0) + (access.invited ?? 0) + (access.disabled ?? 0)
}
