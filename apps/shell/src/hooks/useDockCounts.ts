/**
 * The dock's badge counts (#756 §4.5, §11). The shell owns them and never
 * loads a module remote for one. Classes not marked, exam results ready to
 * publish and draft invoices are read from what Today already loaded, with no
 * request of their own; staff who can't sign in is one small read with the
 * first wave, for the school's leaders. Which of them a module shows is
 * `moduleLead`'s rule in phone-dock.ts. Accounts overdue more than 30 days
 * has no source yet (the server counts overdue invoices, not accounts), so
 * Finance and Accounts carry no badge.
 */
import { useMemo } from 'react'
import { useAppStore } from '../stores/app.store'
import { useAttendanceMode } from './useAttendanceMode'
import { useClassesNotMarkedCount, useDraftInvoiceCount, useExamsToPublishCount, useStaffCantSignIn } from './useHomeData'
import type { DockCounts } from '../lib/phone-dock'
import type { PhonePersona } from '../lib/phone-persona'

export function useDockCounts(persona: PhonePersona | null, allowed: ReadonlySet<string>): DockCounts {
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const lead = persona === 'admin' || persona === 'principal'
  const mode = useAttendanceMode()
  const classesNotMarked = useClassesNotMarkedCount(schoolId, lead ? 'school' : persona === 'teacher' ? 'mine' : null, mode)
  const staffCantSignIn = useStaffCantSignIn(schoolId, lead && (allowed.has('people') || allowed.has('people:staff')))
  const invoicesToIssue = useDraftInvoiceCount(schoolId, lead && allowed.has('finance:invoices'))
  const examsToPublish = useExamsToPublishCount(schoolId, lead && allowed.has('academics:exams'))
  return useMemo(() => ({ classesNotMarked, staffCantSignIn, invoicesToIssue, examsToPublish }), [classesNotMarked, staffCantSignIn, invoicesToIssue, examsToPublish])
}
