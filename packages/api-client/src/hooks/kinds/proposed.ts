/**
 * Contracts the backend has an issue for and has not built: the fields and
 * reads the approved screens need, as the issue proposes them. Each sits
 * behind its own switch, so nothing here is read or drawn until the server
 * answers that switch. When the backend builds one, its type moves to
 * `unpublished.ts` (or comes from @aibrains/shared-types) and leaves this file.
 */
import { apiGet } from '../../index'
import { useMemo } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { useFeatureSwitches } from '../../features/useFeature'
import { FRESH_MS, asStaff, seg, type Access, type Id } from './read'

/** edforge #2546, switch `acadLeaveReturnTime`: on a half-day leave item, when the person is back. */
export interface LeaveReturnTime {
  /** HH:mm, school time. */
  returnTime?: string
}

/** edforge #2547, switch `acadEventAgenda` (and the notice it names, #2479, switch `acadNoticeReaders`): on one day's event. */
export interface DayEventProposed {
  /** At most 80 characters, on staff and faculty events only. Families never see it. */
  agenda?: string
  /** The notice that told families about this event (edforge #2549). */
  noticeId?: string
}

/** edforge #2426, switch `acadExamWriters`: on an `exam_not_ready` attention item. */
export interface ExamWritersProposed {
  /** Papers of the exam with no paper written yet. */
  papersNotWritten?: number
  /** Of those, the papers with no writer named. */
  papersWithoutWriter?: number
}

/** edforge #2479 (built, unmerged), switch `acadNoticeReaders`: who of a notice's audience has read it. */
interface NoticeReaders {
  noticeId: string
  audience: string
  audienceCount: number
  readCount: number
  notReadCount: number
  /** The staff part of the audience couldn't be listed in full. */
  partial?: boolean
}

const notReadCounts = (reads: readonly { data?: NoticeReaders }[]) => reads.map((r) => (r.data && !r.data.partial ? r.data.notReadCount : undefined))

/** How many of each notice's audience haven't read it, by notice id; empty while the switch is off or a read hasn't answered. */
export function useNoticesNotRead(schoolId: Id, noticeIds: readonly string[], { canRead = true }: Access = {}): ReadonlyMap<string, number> {
  const { isOn } = useFeatureSwitches()
  // The server also needs acadNotices on, and answers 404 without it.
  const on = canRead && !!schoolId && isOn('acadNoticeReaders')
  const notRead = useQueries({
    queries: noticeIds.map((noticeId) => ({
      queryKey: ['notices', schoolId, 'readers', noticeId] as const,
      queryFn: () => apiGet<NoticeReaders>(`/academics/notices/${seg(noticeId)}/readers`, { schoolId }, asStaff),
      enabled: on,
      staleTime: FRESH_MS,
    })),
    combine: notReadCounts,
  })
  return useMemo(() => new Map(on ? noticeIds.flatMap((id, i) => (notRead[i] === undefined ? [] : [[id, notRead[i]!] as const])) : []), [on, noticeIds, notRead])
}

/** edforge #2534, switch `acadProctorDuties`: one of the signed-in staff member's own exam duties. */
export interface ProctorDuty {
  sittingId: string
  examId: string
  /** YYYY-MM-DD. */
  date: string
  /** HH:mm, school time. */
  startTime: string
  endTime: string
  room: string
  gradeLevel: string
  subject: string
  role: 'proctor' | 'lead'
}

const dutyLists = (reads: readonly { data?: { items: ProctorDuty[] } }[]) => reads.map((r) => r.data?.items)

/** The signed-in staff member's own exam duties by day, for the days asked; a day is absent until it answers, and all are while the switch is off. */
export function useOwnProctorDuties(schoolId: Id, dates: readonly string[], { canRead = true }: Access = {}): ReadonlyMap<string, readonly ProctorDuty[]> {
  const { isOn } = useFeatureSwitches()
  const on = canRead && !!schoolId && isOn('acadProctorDuties')
  const lists = useQueries({
    queries: dates.map((date) => ({
      queryKey: ['exam-duties', schoolId, 'mine', date] as const,
      queryFn: () => apiGet<{ items: ProctorDuty[] }>('/academics/exam-duties/mine', { schoolId, date }, asStaff),
      enabled: on,
      staleTime: FRESH_MS,
    })),
    combine: dutyLists,
  })
  return useMemo(() => new Map(on ? dates.flatMap((d, i) => (lists[i] ? [[d, lists[i]!] as const] : [])) : []), [on, dates, lists])
}

/** edforge #2403, switch `acadBusAideGaps`: a bus whose aide is off on a day. */
export interface BusAideGap {
  routeId: string
  /** "Bus 3" */
  busLabel: string
  /** The coach company the aide works for, when there is one. */
  provider?: string
  /** Who rode in their place this morning. */
  coveredThisMorningBy?: string
}

const NO_GAPS: readonly BusAideGap[] = []

/** The buses with no aide that day; empty while the switch is off or the read hasn't answered. */
export function useBusAideGaps(schoolId: Id, date: string, { canRead = true }: Access = {}): readonly BusAideGap[] {
  const { isOn } = useFeatureSwitches()
  const on = canRead && !!schoolId && isOn('acadBusAideGaps')
  const { data } = useQuery({
    queryKey: ['transport', schoolId, 'aide-gaps', date],
    queryFn: () => apiGet<{ items: BusAideGap[] }>('/academics/transport/aide-gaps', { schoolId, date }, asStaff),
    enabled: on,
    staleTime: FRESH_MS,
  })
  return (on && data?.items) || NO_GAPS
}
