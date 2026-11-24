/**
 * Classroom capacity helpers shared by the classroom list, cards and rosters.
 * The create and edit form schema lives in classroom.form.ts.
 */

// ============================================================================
// CAPACITY HELPERS
// ============================================================================

/**
 * Get capacity color class based on enrollment ratio
 */
export function getCapacityColor(current: number, max: number): string {
  if (max === 0) return 'bg-[rgb(var(--border-primary)/0.4)]'
  const ratio = current / max
  if (ratio >= 0.9) return 'bg-[rgb(var(--accent-finance))]'
  if (ratio >= 0.75) return 'bg-[rgb(var(--accent-attendance))]'
  return 'bg-[rgb(var(--accent-enrollment))]'
}

/**
 * Get capacity text color
 */
export function getCapacityTextColor(current: number, max: number): string {
  if (max === 0) return 'text-[rgb(var(--text-tertiary))]'
  const ratio = current / max
  if (ratio >= 0.9) return 'text-[rgb(var(--state-danger-fg))]'
  if (ratio >= 0.75) return 'text-amber-600'
  return 'text-[rgb(var(--state-success-fg))]'
}

/**
 * Get capacity label (e.g., "28 / 30")
 */
export function getCapacityLabel(current: number, max: number): string {
  return `${current} / ${max}`
}

/**
 * Get capacity percentage
 */
export function getCapacityPercent(current: number, max: number): number {
  if (max === 0) return 0
  return Math.min(100, Math.round((current / max) * 100))
}
