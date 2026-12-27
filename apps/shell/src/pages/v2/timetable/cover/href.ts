/**
 * Where Find a cover opens: the timetable's cover sheet for one class's period
 * today. Today, the calendar's period card and the Staff list link here.
 */
import { placeHref, type V2Role } from '../../../../config/nav-v2'

/** The cover sheet for this class and period, or null where the role has no sheet yet. */
export function coverHref(role: V2Role, sectionId: string, classPeriodId: string): string | null {
  const base = placeHref('timetable/cover', role)
  if (!base) return null
  return `${base}&section=${encodeURIComponent(sectionId)}&period=${encodeURIComponent(classPeriodId)}`
}

/** The class and period a cover address names, or null. */
export function coverParams(search: string): { sectionId: string; classPeriodId: string } | null {
  const q = new URLSearchParams(search)
  const sectionId = q.get('section')
  const classPeriodId = q.get('period')
  return q.get('view') === 'cover' && sectionId && classPeriodId ? { sectionId, classPeriodId } : null
}
