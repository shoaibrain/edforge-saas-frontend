/**
 * The reads behind "This week": the school's exams, each of the next seven
 * days' events (the server answers one day at a time) and the homerooms'
 * sizes, which tell a whole grade from part of one.
 */
import { useMemo } from 'react'
import { useDayEvents, useExamList, useSectionsSummary } from '@edforge/api-client/hooks'
import { thisWeek, weekDays, type WeekEvent, type WeekView } from './model/this-week'

export type ThisWeek = { state: 'loading' | 'off' } | { state: 'failed'; retry: () => void } | { state: 'ready'; view: WeekView | null }

export function useThisWeek(schoolId: string, today: string, enabled: boolean): ThisWeek {
  const days = useMemo(() => weekDays(today), [today])
  const canRead = enabled
  const d0 = useDayEvents(schoolId, days[0], { canRead }), d1 = useDayEvents(schoolId, days[1], { canRead })
  const d2 = useDayEvents(schoolId, days[2], { canRead }), d3 = useDayEvents(schoolId, days[3], { canRead })
  const d4 = useDayEvents(schoolId, days[4], { canRead }), d5 = useDayEvents(schoolId, days[5], { canRead })
  const d6 = useDayEvents(schoolId, days[6], { canRead })
  const exams = useExamList(schoolId, { limit: 50 }, { canRead })
  const classes = useSectionsSummary(schoolId, { date: today }, { canRead })

  return useMemo<ThisWeek>(() => {
    const reads = [d0, d1, d2, d3, d4, d5, d6]
    if (!enabled || reads.some((r) => r.state === 'off')) return { state: 'off' }
    if ([...reads, exams, classes].some((r) => r.state === 'loading')) return { state: 'loading' }
    const failed = [...reads, exams, classes].filter((r) => r.state !== 'ready')
    if (failed.length) return { state: 'failed', retry: () => failed.forEach((r) => void r.refetch()) }
    const events = new Map<string, WeekEvent[]>(days.map((day, i) => [day, (reads[i].data?.items ?? []).map((e) => ({ ...e, description: e.description ?? '' }))]))
    const gradeSize = new Map<string, number>()
    for (const c of classes.data?.items ?? []) if (!c.courseId && c.gradeLevel) gradeSize.set(c.gradeLevel, (gradeSize.get(c.gradeLevel) ?? 0) + c.studentCount)
    const list = (exams.rows ?? []).flatMap((x) => (x.startDate && x.endDate ? [{ examId: x.examId, examName: x.examName, startDate: x.startDate, endDate: x.endDate, gradeLevels: x.gradeLevels }] : []))
    return { state: 'ready', view: thisWeek({ today, exams: list, events, gradeSize }) }
  }, [enabled, today, days, d0, d1, d2, d3, d4, d5, d6, exams, classes])
}
