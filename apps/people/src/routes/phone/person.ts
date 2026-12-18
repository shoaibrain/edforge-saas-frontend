/** The person's record and roster row, for the phone's Sign-in screen. */
import { useMemo } from 'react'
import { useActiveSchoolId } from '../../stores/app.store'
import { useStaffDetail } from '../../hooks'
import { usePeopleRoster } from '../../hooks/usePeopleData'
import { personRow, type PersonRow } from '../../lib/people'

export function usePerson(staffId: string) {
  const schoolId = useActiveSchoolId()
  const detail = useStaffDetail(staffId)
  const roster = usePeopleRoster(schoolId, { leave: true, classrooms: true, accounts: true })
  const staff = detail.data
  const row: PersonRow | undefined = useMemo(
    () => (staff ? personRow(roster.rows, staff, { schoolId, today: roster.today, leaves: roster.leaves }) : undefined),
    [staff, roster.rows, roster.today, roster.leaves, schoolId],
  )
  return { schoolId, staff, row, roster, loading: detail.isLoading, error: detail.isError && !staff, refetch: () => void detail.refetch() }
}
