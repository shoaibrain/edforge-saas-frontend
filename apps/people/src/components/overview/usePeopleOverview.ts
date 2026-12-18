/**
 * The People overview's reads (S10-03, P5), once for every width: the roster
 * with leave and logins (the same reads as People › Staff, so the figures
 * agree), the school's configuration, and today's staff attendance only where
 * the school keeps it. A phone reads no user accounts. No classrooms and no
 * audit: the overview shows neither.
 */
import { useMemo } from 'react'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { useIsPhone } from '@edforge/ui'
import { cantSignIn } from '@edforge/types'
import { useActiveSchoolId } from '../../stores/app.store'
import { useStaffRights } from '../../hooks/useStaffRights'
import { usePeopleRoster, useSchoolClosed, useSchoolConfig, useStaffAttendance, useStaffCantSignIn } from '../../hooks/usePeopleData'
import { awayPeople, buildRegister, dayStatusOf, inToday, isWaiting, staffRoom } from '../../lib/people'

/** What the sentence lead can say from the data in hand (the cover line waits on gap A5). */
type OverviewLead =
  | { kind: 'closed' }
  | { kind: 'staff'; onStaff: number }
  | { kind: 'in'; in: number; of: number; away: number }
  | { kind: 'working'; working: number; of: number; away: number }

export function usePeopleOverview() {
  const schoolId = useActiveSchoolId()
  const isLead = useIsSchoolLead(schoolId)
  const isAdmin = useIsTenantAdmin()
  const { canAddStaff, canDecideLeave } = useStaffRights(schoolId)
  // A phone never pages through the user accounts: its Can't sign in is the
  // staff summary the dock's Staff badge reads, under the same query key.
  const isPhone = useIsPhone()
  const roster = usePeopleRoster(schoolId, { leave: true, accounts: !isPhone })
  const summaryCantSignIn = useStaffCantSignIn(schoolId, isAdmin && isPhone)
  const { rows, leaves, today, leaveMissing, counts } = roster
  const config = useSchoolConfig(schoolId)
  const closed = useSchoolClosed(schoolId, today)
  const keepsAttendance = isLead && config.data?.features?.staffAttendance === true
  const attendance = useStaffAttendance(schoolId, today, today, keepsAttendance)
  const day = keepsAttendance ? attendance.data?.days.find((d) => d.date === today) : undefined
  const lines = useMemo(() => buildRegister(rows, leaves, day, today), [rows, leaves, day, today])
  // Who is away needs the leader's leave read; anyone marked not in once today's attendance is saved.
  const leaveKnown = isLead && !leaveMissing
  const away = useMemo(() => (leaveKnown ? awayPeople(rows, day ? lines : null) : []), [leaveKnown, rows, day, lines])
  const awayIds = useMemo(() => new Set(away.map((a) => a.row.id)), [away])
  // Only a saved day says who is not marked yet; before it is saved nobody is.
  const unmarkedIds = useMemo(() => new Set(day ? lines.filter((l) => dayStatusOf(l) === 'unmarked').map((l) => l.row.id) : []), [day, lines])
  const desks = useMemo(() => staffRoom(rows, awayIds, unmarkedIds), [rows, awayIds, unmarkedIds])
  const waiting = useMemo(
    () => (canDecideLeave && leaveKnown ? leaves.filter((l) => isWaiting(l.status)).sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '')) : []),
    [canDecideLeave, leaveKnown, leaves],
  )
  const loginsKnown = rows.some((r) => r.login !== 'unknown')
  const cantSignInRows = useMemo(() => (loginsKnown ? rows.filter((r) => r.onStaff && cantSignIn(r.login)) : []), [loginsKnown, rows])
  const attendanceOn = keepsAttendance && attendance.isSuccess
  const tally = inToday(lines, day)
  const seated = counts.onStaff - counts.suspended

  const lead: OverviewLead = closed
    ? { kind: 'closed' }
    : !leaveKnown
      ? { kind: 'staff', onStaff: seated }
      : attendanceOn && tally
        ? { kind: 'in', in: tally.in, of: tally.of, away: away.length }
        : { kind: 'working', working: counts.working, of: seated, away: away.length }

  return {
    ...roster,
    schoolId,
    isLead,
    isAdmin,
    /** create:staff at the school (Principal or a TenantAdmin). */
    canAddStaff,
    /** manage:staff: decides leave, so Review leave is theirs. */
    canDecideLeave,
    leaveKnown,
    closed,
    lead,
    away,
    desks,
    unmarked: unmarkedIds.size,
    /** Staff attendance is kept here and today's read is in. */
    attendanceOn,
    /** Today's staff attendance is saved. */
    attendanceTaken: !!day,
    /** Leave requests waiting on this viewer's decision, oldest first. */
    waiting,
    /** Organization admins give logins: the Staff list's "Can't sign in yet" once logins are read; on a phone the summary's. */
    cantSignIn: !isAdmin ? undefined : loginsKnown ? cantSignInRows.length : summaryCantSignIn,
    cantSignInRows,
  }
}

export type PeopleOverview = ReturnType<typeof usePeopleOverview>
