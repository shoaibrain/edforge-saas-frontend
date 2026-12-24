/**
 * The v2 frame's Needs you figures, by place id (app/host.js `NEEDS`): leave
 * waiting on a leader's People, classes not marked on a teacher's Classes, and
 * nothing anywhere else. The frame asks the server for neither: each is drawn
 * once a page has read what it counts (the approvals inbox; today's
 * attendance and classes) and the place stands without a figure until then. A
 * figure on every page needs a combined count from the server. The design also
 * badges a parent's Fees, which has no read yet, so it draws none.
 */
import { useMemo } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { useApprovalsHeld } from '@edforge/api-client/hooks'
import { useAppStore } from '../stores/app.store'
import { useAttendanceMode } from './useAttendanceMode'
import { useClassesNotMarkedCount } from './useHomeData'
import { isSchoolsHub } from '../components/schools/hub'
import type { V2Role } from '../config/nav-v2'

const LEADERS: ReadonlySet<V2Role> = new Set(['admin', 'principal', 'vice-principal'])

/** `peopleOpen`: the person may open People; without it no leave is read. */
export function useV2Needs(role: V2Role | null, peopleOpen: boolean): ReadonlyMap<string, number> {
  const schoolId = useAppStore((s) => s.activeSchoolId)
  // The Schools hub spans every school, and a figure counts one school's work: none there (P-6, S12-05).
  const hub = useRouterState({ select: (s) => isSchoolsHub(s.location.pathname) })
  const leader = !!role && LEADERS.has(role)
  const approvals = useApprovalsHeld(schoolId, { money: false, canRead: leader && peopleOpen && !hub })
  const notMarked = useClassesNotMarkedCount(schoolId, role === 'teacher' && !hub ? 'mine' : null, useAttendanceMode())
  const leave = approvals?.groups.staffLeave
  const waiting = leave?.state === 'known' ? leave.value : 0
  return useMemo(() => {
    const needs = new Map<string, number>()
    if (hub) return needs
    if (waiting > 0) needs.set('people', waiting)
    if (notMarked) needs.set('classes', notMarked)
    return needs
  }, [hub, waiting, notMarked])
}
