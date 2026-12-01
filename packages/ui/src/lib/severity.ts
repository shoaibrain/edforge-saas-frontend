/**
 * How late is late (#717 F0b): under 60 days is a warning, 60 or more is
 * danger. One rule so every finance screen colours the same debt the same way.
 */

export type LateSeverity = 'warning' | 'danger'

export function lateSeverity(days: number): LateSeverity {
  return days >= 60 ? 'danger' : 'warning'
}

export type LateLabelT = (key: string, options: { count: number }) => string

/**
 * "12 days late" through the caller's `t`. The plural key lives in the
 * `payments` namespace (en + ne); pass another `key` to use your own.
 */
export function lateLabel(days: number, t: LateLabelT, key = 'payments:accountsList.table.daysLate'): string {
  return t(key, { count: days })
}
