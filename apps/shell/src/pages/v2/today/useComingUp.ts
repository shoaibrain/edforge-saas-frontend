/**
 * The reads behind a teacher's "Coming up": the next seven days' events (one
 * day at a time), the school's exams, the person's own staff id (events name
 * staff by it), and their homeroom's parent meetings with the times they hold.
 */
import { useMemo } from 'react'
import { studentsBooked, useDayEvents, useExamList, useMeetingDays, useMeetingTimes, useOwnAccount, useOwnProctorDuties } from '@edforge/api-client/hooks'
import { comingUp, upDays, type ComingUpView, type UpEvent } from './model/coming-up'
import type { TeacherContext } from './useTeacherToday'

export type ComingUp = { state: 'loading' | 'off' } | { state: 'failed'; retry: () => void } | { state: 'ready'; view: ComingUpView | null }

export function useComingUp(schoolId: string, today: string, now: string, userId: string, context: TeacherContext | undefined, { withExams = true } = {}): ComingUp {
  const days = useMemo(() => upDays(today), [today])
  const canRead = !!context
  const d0 = useDayEvents(schoolId, days[0], { canRead }), d1 = useDayEvents(schoolId, days[1], { canRead })
  const d2 = useDayEvents(schoolId, days[2], { canRead }), d3 = useDayEvents(schoolId, days[3], { canRead })
  const d4 = useDayEvents(schoolId, days[4], { canRead }), d5 = useDayEvents(schoolId, days[5], { canRead })
  const d6 = useDayEvents(schoolId, days[6], { canRead })
  const exams = useExamList(schoolId, { limit: 50 }, { canRead: canRead && withExams })
  const own = useOwnAccount(userId, { canRead })
  const meetings = useMeetingDays(schoolId, today, { canRead: canRead && !!context?.homeroom })
  const day = meetings.state === 'ready' ? meetings.data?.items.find((m) => m.status !== 'draft' && days.includes(m.date)) : undefined
  const times = useMeetingTimes(schoolId, day?.ptmId ?? '', { teacherUserId: userId, canRead: !!day })
  const examDays = useMemo(() => [...new Set((exams.rows ?? []).flatMap((x) => (x.startDate && days.includes(x.startDate) ? [x.startDate] : [])))], [exams.rows, days])
  const duties = useOwnProctorDuties(schoolId, examDays, { canRead })

  return useMemo<ComingUp>(() => {
    const reads = [d0, d1, d2, d3, d4, d5, d6]
    if (!context || reads.some((r) => r.state === 'off')) return { state: 'off' }
    const wanted = withExams ? [...reads, exams] : reads
    if ([...wanted, own].some((r) => r.state === 'loading') || meetings.state === 'loading' || (day && times.state === 'loading')) return { state: 'loading' }
    const failed = wanted.filter((r) => r.state !== 'ready')
    if (failed.length) return { state: 'failed', retry: () => failed.forEach((r) => void r.refetch()) }
    const events = new Map<string, UpEvent[]>(days.map((d, i) => [d, (reads[i].data?.items ?? []).map((e) => ({ ...e, description: e.description ?? '' }))]))
    const list = (exams.rows ?? []).flatMap((x) => (x.startDate && x.endDate ? [{ examId: x.examId, examName: x.examName, startDate: x.startDate, endDate: x.endDate, gradeLevels: x.gradeLevels }] : []))
    const mine = day && times.state === 'ready' ? times.data?.items ?? [] : []
    const meeting = day && context.homeroom && mine.length
      ? { date: day.date, times: mine.map((t) => ({ startTime: t.startTime, endTime: t.endTime, location: t.location })), booked: studentsBooked(mine, context.homeroom.studentIds) }
      : undefined
    return {
      state: 'ready',
      view: comingUp({ today, now, events, exams: list, staffId: own.state === 'ready' ? own.data?.staffId : undefined, grades: context.grades, homeroom: context.homeroom, meeting, duties, periodAt: context.periodAt }),
    }
  }, [context, today, now, days, d0, d1, d2, d3, d4, d5, d6, exams, own, meetings.state, day, times, duties, withExams])
}
