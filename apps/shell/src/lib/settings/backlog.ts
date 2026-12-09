/** The attendance backlog window (#1628 R4B-4): whole school days, 1–30; the server's default is 5. */
export const BACKLOG_MIN = 1
export const BACKLOG_MAX = 30
export const BACKLOG_DEFAULT = 5

export function backlogDaysValid(value: string): boolean {
  if (!/^\d+$/.test(value.trim())) return false
  const n = Number(value)
  return n >= BACKLOG_MIN && n <= BACKLOG_MAX
}

/** The school's window: its own setting, else the server's default. */
export function backlogDaysOf(config: { attendanceBacklogDays?: unknown } | null | undefined): number {
  const n = config?.attendanceBacklogDays
  return typeof n === 'number' && Number.isInteger(n) && n >= BACKLOG_MIN && n <= BACKLOG_MAX ? n : BACKLOG_DEFAULT
}
