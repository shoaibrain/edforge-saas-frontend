/**
 * The reads behind a teacher's "Coming up": the next seven days' events, the school's exams, the person's own staff id (events name
 * staff by it), and their homeroom's parent meetings with the times they hold.
 */
import { useMemo } from 'react'
import { studentsBooked, useExamList, useMeetingDays, useMeetingTimes, useOwnProctorDuties, useRangeEvents } from '@edforge/api-client/hooks'
import { useCurrentUserProfile } from '../../../hooks/useCurrentUserAvatar'
import { comingUp, eventSpan, upDays, type ComingUpView, type UpEvent } from './model/coming-up'
import type { TeacherContext } from './useTeacherToday'

export type ComingUp = { state: 'loading' | 'off' } | { state: 'failed'; retry: () => void } | { state: 'ready'; view: ComingUpView | null }

export function useComingUp(schoolId: string, today: string, now: string, userId: string, context: TeacherContext | undefined, { withExams = true } = {}): ComingUp {
  const days = useMemo(() => upDays(today), [today])
  const canRead = !!context
  const [from, to] = eventSpan(today)
  const week = useRangeEvents(schoolId, from, to, { canRead })
  const exams = useExamList(schoolId, { limit: 50 }, { canRead: canRead && withExams })
  // The app frame's read of the person's own record, so Today asks for it once.
  const own = useCurrentUserProfile()
  const meetings = useMeetingDays(schoolId, today, { canRead: canRead && !!context?.homeroom })
  const day = meetings.state === 'ready' ? meetings.data?.items.find((m) => m.status !== 'draft' && days.includes(m.date)) : undefined
  const times = useMeetingTimes(schoolId, day?.ptmId ?? '', { teacherUserId: userId, canRead: !!day })
  const examDays = useMemo(() => [...new Set((exams.rows ?? []).flatMap((x) => (x.startDate && days.includes(x.startDate) ? [x.startDate] : [])))], [exams.rows, days])
  const duties = useOwnProctorDuties(schoolId, examDays, { canRead })

  return useMemo<ComingUp>(() => {
    if (!context || week.state === 'off') return { state: 'off' }
    const wanted = withExams ? [week, exams] : [week]
    if (wanted.some((r) => r.state === 'loading') || own.isLoading || meetings.state === 'loading' || (day && times.state === 'loading')) return { state: 'loading' }
    const failed = wanted.filter((r) => r.state !== 'ready')
    if (failed.length) return { state: 'failed', retry: () => failed.forEach((r) => void r.refetch()) }
    const events = new Map<string, UpEvent[]>(days.map((d) => [d, (week.byDate.get(d) ?? []).map((e) => ({ ...e, description: e.description ?? '' }))]))
    const list = (exams.rows ?? []).flatMap((x) => (x.startDate && x.endDate ? [{ examId: x.examId, examName: x.examName, startDate: x.startDate, endDate: x.endDate, gradeLevels: x.gradeLevels }] : []))
    const mine = day && times.state === 'ready' ? times.data?.items ?? [] : []
    const meeting = day && context.homeroom && mine.length
      ? { date: day.date, times: mine.map((t) => ({ startTime: t.startTime, endTime: t.endTime, location: t.location })), booked: studentsBooked(mine, context.homeroom.studentIds) }
      : undefined
    return {
      state: 'ready',
      view: comingUp({ today, now, events, exams: list, staffId: own.data?.staffId, grades: context.grades, homeroom: context.homeroom, meeting, duties, periodAt: context.periodAt }),
    }
  }, [context, today, now, days, week, exams, own.isLoading, own.data, meetings.state, day, times, duties, withExams])
}
