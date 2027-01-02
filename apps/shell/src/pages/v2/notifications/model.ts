import { inAppWords } from '../messages/staff-inbox'
import type { SystemMessageCategoryDto } from '@aibrains/shared-types'
import type { SchoolMessage } from '@edforge/api-client/hooks'

export type NotifyPersona = 'parent' | 'student' | 'staff'

const CATEGORIES: Readonly<Record<NotifyPersona, readonly SystemMessageCategoryDto[]>> = {
  parent: ['attendance', 'transport', 'reminder', 'notice', 'billing', 'general'],
  student: ['attendance', 'reminder', 'notice', 'general'],
  staff: ['reminder', 'notice', 'general'],
}

export const categoriesFor = (persona: NotifyPersona) => CATEGORIES[persona]

export const notifyPersona = (role: string | null): NotifyPersona => (role === 'parent' || role === 'student' ? role : 'staff')

export const DEFAULT_QUIET = { start: '21:00', end: '06:00' }

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** `now` and both ends are HH:MM on the school's clock. The window may cross midnight. */
export function isQuiet(quiet: { start: string; end: string } | null, now: string): boolean {
  if (!quiet) return false
  const [at, start, end] = [minutes(now), minutes(quiet.start), minutes(quiet.end)]
  return start <= end ? at >= start && at < end : at >= start || at < end
}

/** The newest title the school sent in each category: what a lock screen would show. */
export function examplesOf(notes: readonly SchoolMessage[]): Partial<Record<SystemMessageCategoryDto, string>> {
  const out: Partial<Record<SystemMessageCategoryDto, string>> = {}
  for (const n of [...notes].sort((a, b) => b.deliveredAt.localeCompare(a.deliveredAt))) out[n.category] ??= inAppWords(n.title)
  return out
}
