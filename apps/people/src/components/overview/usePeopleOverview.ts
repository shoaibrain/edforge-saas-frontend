/**
 * The People overview's reads (S10-03), once for every width: the roster with
 * leave and logins (the same reads as People › Staff, so the figures agree),
 * the school's configuration, and today's staff attendance only where the
 * school keeps it. A phone reads no user accounts. No classrooms and no audit: the board has neither.
 */
import { useMemo } from 'react'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { useIsPhone } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { useStaffRights } from '../../hooks/useStaffRights'
import { usePeopleRoster, useSchoolClosed, useSchoolConfig, useStaffAttendance, useStaffCantSignIn } from '../../hooks/usePeopleData'
import { awayPeople, buildRegister, inToday, weekLeave } from '../../lib/people'

export function usePeopleOverview() {
  const schoolId = useActiveSchoolId()
  const isLead = useIsSchoolLead(schoolId)
  const isAdmin = useIsTenantAdmin()
  const { canAddStaff, canDecideLeave } = useStaffRights(schoolId)
  // A phone never pages through the user accounts: its Can't sign in is the
  // staff summary the dock's Staff badge reads, under the same query key.
  const isPhone = useIsPhone()
  const roster = usePeopleRoster(schoolId, { leave: true, accounts: !isPhone })
  const summaryCantSignIn = useStaffCantSignIn(schoolId, isLead && isPhone)
  const { rows, leaves, today, leaveMissing } = roster
  const config = useSchoolConfig(schoolId)
  const closed = useSchoolClosed(schoolId, today)
  const attendanceOn = isLead && config.data?.features?.staffAttendance === true
  const attendance = useStaffAttendance(schoolId, today, today, attendanceOn)
  const day = attendanceOn ? attendance.data?.days.find((d) => d.date === today) : undefined
  const lines = useMemo(() => buildRegister(rows, leaves, day, today), [rows, leaves, day, today])
  // Who is away needs the leader's leave read; anyone marked not in once today's attendance is saved.
  const leaveKnown = isLead && !leaveMissing
  const away = useMemo(() => (leaveKnown ? awayPeople(rows, day ? lines : null) : []), [leaveKnown, rows, day, lines])
  const awayIds = useMemo(() => new Set(away.map((a) => a.row.id)), [away])
  const week = useMemo(() => (leaveKnown ? weekLeave(rows, leaves, today) : []), [leaveKnown, rows, leaves, today])
  const loginsKnown = rows.some((r) => r.login !== 'unknown')
  return {
    ...roster,
    schoolId,
    isLead,
    isAdmin,
    /** create:staff at the school (Principal or a TenantAdmin). */
    canAddStaff,
    /** manage:staff: decides leave, so the band's Leave to decide is theirs. */
    canDecideLeave,
    leaveKnown,
    closed,
    loginsKnown,
    /** The Staff list's "Can't sign in yet" count once logins are read; on a phone the summary's, when it is exact. */
    cantSignIn: loginsKnown ? roster.counts.cantSignIn : summaryCantSignIn,
    /** Staff attendance is kept here and today's read is in (the column waits for it). */
    attendanceOn: attendanceOn && attendance.isSuccess,
    tally: inToday(lines, day),
    away,
    awayIds,
    week,
  }
}

export type PeopleOverview = ReturnType<typeof usePeopleOverview>
