/**
 * The v2 frame's Needs you figures, by place id (app/host.js `NEEDS`): leave
 * waiting on People for whoever decides it, classes not marked on a teacher's
 * Classes, bills waiting on a parent's Fees, and nothing anywhere else. A
 * teacher and a parent have theirs on every page: the frame reads today's
 * classes here and a parent's bills in `ParentBillsRead`, under the keys their
 * pages read, so those pages ask nothing more. A leader's waiting leave is drawn
 * once a page has read it.
 */
import { useMemo } from 'react'
import { useRouterState } from '@tanstack/react-router'
import type { AttendancePolicy } from '@aibrains/shared-types'
import { useSectionsSummary, useStaffLeaveWaitingHeld, useTimetable } from '@edforge/api-client/hooks'
import { schoolToday } from '@edforge/date-utils'
import { useSettings } from '../lib/shell-context'
import { useAppStore } from '../stores/app.store'
import { useAttendanceMode } from './useAttendanceMode'
import { isSchoolsHub } from '../components/schools/hub'
import { useBillsDueHeld } from '../pages/v2/today/useParentToday'
import type { V2Role } from '../config/nav-v2'

/** The design badges People only for who decides leave (kit `decideLeave`): not a vice principal. */
const DECIDERS: ReadonlySet<V2Role> = new Set(['admin', 'principal'])

/**
 * The teacher's classes still to be marked today, from the two reads the
 * teacher's Today makes (their timetable and their classes' attendance), so
 * Today asks nothing more and every other page asks just these two. A
 * once-a-day school counts the homeroom's register (the class with no course);
 * otherwise each class that meets today counts. None on a day without school.
 */
function useOwnClassesNotMarked(schoolId: string, canRead: boolean, today: string, policy: AttendancePolicy): number | undefined {
  const day = useTimetable(schoolId, { mine: true }, today, { canRead })
  const classes = useSectionsSummary(schoolId, { mine: true, date: today }, { canRead })
  if (!canRead || !day.data || !classes.data) return undefined
  if (day.data.isSchoolDay === false) return 0
  // The frame runs on every teacher page, so an answer without its lists counts nothing and never takes the page down.
  const meets = new Set((day.data.periods ?? []).map((p) => p.sectionId))
  const due = (classes.data.items ?? []).filter((c) => (policy === 'daily_presence' ? !c.courseId : !c.courseId || meets.has(c.sectionId)))
  return due.filter((c) => c.attendance?.state === 'not_started' || c.attendance?.state === 'in_progress').length
}

/** `peopleOpen`: the person may open People; without it no leave is read. */
export function useV2Needs(role: V2Role | null, peopleOpen: boolean): ReadonlyMap<string, number> {
  const schoolId = useAppStore((s) => s.activeSchoolId)
  // The Schools hub spans every school, and a figure counts one school's work: none there (P-6, S12-05).
  const hub = useRouterState({ select: (s) => isSchoolsHub(s.location.pathname) })
  const decides = !!role && DECIDERS.has(role)
  const today = schoolToday(useSettings().timezone)
  const waiting = useStaffLeaveWaitingHeld(schoolId, today, { canRead: decides && peopleOpen && !hub })
  const notMarked = useOwnClassesNotMarked(schoolId ?? '', role === 'teacher' && !hub, today, useAttendanceMode())
  const bills = useBillsDueHeld(schoolId ?? '', role === 'parent' && !hub)
  return useMemo(() => {
    const needs = new Map<string, number>()
    if (hub) return needs
    if (waiting) needs.set('people', waiting)
    if (notMarked) needs.set('classes', notMarked)
    if (bills) needs.set('family-fees', bills)
    return needs
  }, [hub, waiting, notMarked, bills])
}
