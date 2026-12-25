/**
 * The reads behind "This week": the school's exams, the next seven days'
 * events and the homerooms' sizes, which tell a whole grade from part of one.
 */
import { useMemo } from 'react'
import { useExamList, useRangeEvents, useSectionsSummary } from '@edforge/api-client/hooks'
import { thisWeek, weekDays, type WeekEvent, type WeekView } from './model/this-week'
import { eventSpan } from './model/coming-up'

export type ThisWeek = { state: 'loading' | 'off' } | { state: 'failed'; retry: () => void } | { state: 'ready'; view: WeekView | null }

export function useThisWeek(schoolId: string, today: string, enabled: boolean): ThisWeek {
  const days = useMemo(() => weekDays(today), [today])
  const canRead = enabled
  const [from, to] = eventSpan(today)
  const week = useRangeEvents(schoolId, from, to, { canRead })
  const exams = useExamList(schoolId, { limit: 50 }, { canRead })
  const classes = useSectionsSummary(schoolId, { date: today }, { canRead })

  return useMemo<ThisWeek>(() => {
    if (!enabled || week.state === 'off') return { state: 'off' }
    if ([week, exams, classes].some((r) => r.state === 'loading')) return { state: 'loading' }
    const failed = [week, exams, classes].filter((r) => r.state !== 'ready')
    if (failed.length) return { state: 'failed', retry: () => failed.forEach((r) => void r.refetch()) }
    const events = new Map<string, WeekEvent[]>(days.map((day) => [day, (week.byDate.get(day) ?? []).map((e) => ({ ...e, description: e.description ?? '' }))]))
    const gradeSize = new Map<string, number>()
    for (const c of classes.data?.items ?? []) if (!c.courseId && c.gradeLevel) gradeSize.set(c.gradeLevel, (gradeSize.get(c.gradeLevel) ?? 0) + c.studentCount)
    const list = (exams.rows ?? []).flatMap((x) => (x.startDate && x.endDate ? [{ examId: x.examId, examName: x.examName, startDate: x.startDate, endDate: x.endDate, gradeLevels: x.gradeLevels }] : []))
    return { state: 'ready', view: thisWeek({ today, exams: list, events, gradeSize }) }
  }, [enabled, today, days, week, exams, classes])
}
