/**
 * The v2 frame's Needs you figures, by place id (app/host.js `NEEDS`): leave
 * waiting on People for whoever decides it, classes not marked on a teacher's
 * Classes, and nothing anywhere else. The frame asks the server for neither:
 * each is drawn once a page has read what it counts (the leader's Today reads
 * the waiting leave; today's attendance and classes) and the place stands
 * without a figure until then. The design also badges a parent's Fees, which
 * has no read yet, so it draws none.
 */
import { useMemo } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { useStaffLeaveWaitingHeld } from '@edforge/api-client/hooks'
import { schoolToday } from '@edforge/date-utils'
import { useSettings } from '../lib/shell-context'
import { useAppStore } from '../stores/app.store'
import { useAttendanceMode } from './useAttendanceMode'
import { useClassesNotMarkedCount } from './useHomeData'
import { isSchoolsHub } from '../components/schools/hub'
import type { V2Role } from '../config/nav-v2'

/** The design badges People only for who decides leave (kit `decideLeave`): not a vice principal. */
const DECIDERS: ReadonlySet<V2Role> = new Set(['admin', 'principal'])

/** `peopleOpen`: the person may open People; without it no leave is read. */
export function useV2Needs(role: V2Role | null, peopleOpen: boolean): ReadonlyMap<string, number> {
  const schoolId = useAppStore((s) => s.activeSchoolId)
  // The Schools hub spans every school, and a figure counts one school's work: none there (P-6, S12-05).
  const hub = useRouterState({ select: (s) => isSchoolsHub(s.location.pathname) })
  const decides = !!role && DECIDERS.has(role)
  const today = schoolToday(useSettings().timezone)
  const waiting = useStaffLeaveWaitingHeld(schoolId, today, { canRead: decides && peopleOpen && !hub })
  const notMarked = useClassesNotMarkedCount(schoolId, role === 'teacher' && !hub ? 'mine' : null, useAttendanceMode())
  return useMemo(() => {
    const needs = new Map<string, number>()
    if (hub) return needs
    if (waiting) needs.set('people', waiting)
    if (notMarked) needs.set('classes', notMarked)
    return needs
  }, [hub, waiting, notMarked])
}
