/**
 * What My leave reads: the signed-in person's own requests since the school
 * year began, with the days the school was shut so a day off is never counted.
 * The session does not carry a staff ID, so the person's account is read first.
 */
import { useContext, useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'
import { leaveKeys, useOwnAccount, useStaffMemberLeave } from '@edforge/api-client/hooks'
import { leaveEnd, leaveRows, leaveStart, ownLeave, type Closures } from '../lib/people'
import { useCurrentAcademicYear } from './useAcademicYear'
import { useSchoolClosures, useSchoolDays } from './usePeopleData'

export function useOwnLeave(schoolId: string, today: string) {
  const client = useQueryClient()
  const account = useOwnAccount(useContext(ABACContext)?.user?.id)
  const staffId = account.data?.staffId
  const read = useStaffMemberLeave(staffId)
  const year = useCurrentAcademicYear(schoolId)
  const schoolDays = useSchoolDays(schoolId)
  const since = year.data?.startDate.slice(0, 10) ?? `${today.slice(0, 4)}-01-01`
  const leaves = useMemo(() => (read.data ?? []).filter((l) => leaveEnd(l) >= since), [read.data, since])
  const from = leaves.map(leaveStart).sort()[0] ?? today
  const to = leaves.map(leaveEnd).sort().at(-1) ?? today
  const closed = useSchoolClosures(schoolId, from, to, leaves.length > 0)
  const own = useMemo(() => {
    const closures: Closures = new Map((closed.data ?? []).map((c) => [c.day, c.name]))
    return ownLeave({ rows: leaveRows({ leaves, today, schoolDays, closures }), since, today, schoolDays, closures })
  }, [leaves, closed.data, schoolDays, since, today])

  // Someone with a login and no staff record has no leave to read.
  const noRecord = account.state === 'ready' && !staffId
  const isError = [account.state, noRecord ? 'ready' : read.state].some((s) => s !== 'ready' && s !== 'loading') || year.isError || closed.isError
  return {
    own,
    account: account.data,
    staffId,
    yearName: year.data?.name,
    isError,
    isLoading: !isError && (account.state === 'loading' || (!noRecord && read.state === 'loading') || year.isLoading || closed.isLoading),
    asOf: client.getQueryState(leaveKeys.person(staffId))?.dataUpdatedAt || null,
    refetch: () => {
      account.refetch()
      if (staffId) read.refetch()
      if (year.isError) void year.refetch()
      if (closed.isError) void closed.refetch()
    },
  }
}
