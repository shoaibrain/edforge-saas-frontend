/**
 * A student's status in the roster's words (Active, Pending, Suspended,
 * Left), so the list, its colour key, the quick look and the profile never
 * disagree. Callers pass `statusGroup(student.status)`.
 */
import { cn } from '@edforge/ui'
import type { StatusGroup } from '../../../lib/school/students'

type Translate = (key: string, values?: Record<string, unknown>) => string

const TONE: Record<StatusGroup, string> = {
  active: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  pending: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  suspended: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
  left: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
}

export function StudentStatusBadge({ group, t }: { group: StatusGroup; t: Translate }) {
  return <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', TONE[group])}>{t(`school.students.status.${group}`)}</span>
}
