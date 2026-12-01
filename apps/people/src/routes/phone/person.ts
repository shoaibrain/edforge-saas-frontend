/** The person's record and roster row, and their status line, shared by P3 and its pushed screens. */
import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { useActiveSchoolId } from '../../stores/app.store'
import { useStaffDetail } from '../../hooks'
import { usePeopleRoster } from '../../hooks/usePeopleData'
import { buildRoster, leaveTypeKey, type PersonRow } from '../../lib/people'

export function usePerson(staffId: string) {
  const schoolId = useActiveSchoolId()
  const detail = useStaffDetail(staffId)
  const roster = usePeopleRoster(schoolId)
  const staff = detail.data
  const row: PersonRow | undefined = useMemo(
    () => (staff ? roster.rows.find((r) => r.id === staff.staffId) ?? buildRoster({ staff: [staff], schoolId: schoolId ?? staff.primarySchoolId, today: roster.today })[0] : undefined),
    [staff, roster.rows, roster.today, schoolId],
  )
  return { schoolId, staff, row, roster, loading: detail.isLoading, error: detail.isError && !staff, refetch: () => void detail.refetch() }
}

/** "On sick leave until 18 Mangsir", "Suspended", "Left · 4 Kartik"; nothing while working. */
export function useStatusLine(row: PersonRow | undefined): { text: string; tone: 'neutral' | 'danger' } | undefined {
  const { t } = useTranslation('people')
  const { format } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  if (!row) return undefined
  const today = row.today
  if (today.kind === 'leave' || today.kind === 'long')
    return { tone: 'neutral', text: t('profile.phone.awayUntil', { type: t(leaveTypeKey(today.leave.leaveType, archetype)).toLowerCase(), date: format(today.leave.endDate.slice(0, 10), 'monthDay') }) }
  if (today.kind === 'suspended') return { tone: 'danger', text: t('today.suspended') }
  if (today.kind === 'left') return { tone: 'neutral', text: today.on ? t('profile.phone.leftOn', { status: t(`today.left.${today.status}`), date: format(today.on, 'monthDay') }) : t(`today.left.${today.status}`) }
  return undefined
}

