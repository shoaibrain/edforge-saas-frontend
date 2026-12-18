/**
 * What waits for the person's decision (student leave, forms to close), for
 * Today's Needs you. Off until the school's acadApprovalsInbox switch is on;
 * while it is off, or the person may not read it, nothing is claimed either way.
 */
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useFeature } from '@edforge/api-client/features'
import { approvalsInboxKeys, getApprovalsInbox, type ApprovalsInbox } from '@edforge/api-client/school-life'

export interface InboxNeeds {
  /** False while the switch is off or the read is still on its first answer. */
  ready: boolean
  /** The switch is on, so a missing figure is a real gap and not a dark feature. */
  on: boolean
  studentLeave: number | null
  guardianForms: number | null
  /** Kinds the read could not check: their count is unknown, not zero. */
  unavailable: ApprovalsInbox['unavailable']
}

export function useApprovalsInbox(schoolId: string, canRead: boolean): InboxNeeds {
  const on = useFeature('acadApprovalsInbox')
  const q = useQuery({ queryKey: approvalsInboxKeys.school(schoolId), queryFn: () => getApprovalsInbox(schoolId), enabled: on && canRead && !!schoolId, staleTime: 60_000 })
  const { data, isError } = q
  return useMemo((): InboxNeeds => {
    if (!on || !canRead) return { ready: true, on: false, studentLeave: null, guardianForms: null, unavailable: [] }
    if (isError) return { ready: true, on: true, studentLeave: null, guardianForms: null, unavailable: ['student_leave', 'guardian_form'] }
    if (!data) return { ready: false, on: true, studentLeave: null, guardianForms: null, unavailable: [] }
    const down = new Set(data.unavailable)
    return {
      ready: true,
      on: true,
      studentLeave: down.has('student_leave') ? null : (data.counts.student_leave ?? 0),
      guardianForms: down.has('guardian_form') ? null : (data.counts.guardian_form ?? 0),
      unavailable: data.unavailable,
    }
  }, [on, canRead, data, isError])
}
