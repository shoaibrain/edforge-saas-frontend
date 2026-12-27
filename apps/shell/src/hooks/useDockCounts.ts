/**
 * The dock's badge counts (#756 §4.5, §11). The shell owns them and never
 * loads a module remote for one. Classes not marked, exam results ready to
 * publish and draft invoices are read from what Today already loaded, with no
 * request of their own; staff who can't sign in is one small read with the
 * first wave, for the school's leaders. Which of them a module shows is
 * `moduleLead`'s rule in lib/persona-places.ts. Accounts overdue more than 30 days
 * comes from the same cached dashboard summary as the draft invoices
 * (`overdueAccounts.over30`); from an older server that doesn't send it, it
 * stays unknown and Finance and Accounts carry no badge.
 */
import { useMemo } from 'react'
import { useAppStore } from '../stores/app.store'
import { useAttendanceMode } from './useAttendanceMode'
import { useAccountsOverdue30Count, useClassesNotMarkedCount, useDraftInvoiceCount, useExamsToPublishCount, useStaffCantSignIn } from './useHomeData'
import type { DockCounts } from '../lib/persona-places'
import type { PhonePersona } from '../lib/phone-persona'

/** `cacheOnly`: read what the first wave left and add no request: the rail and the sidebar (S7-09), and a dock that draws no staff badge on its page. */
export function useDockCounts(persona: PhonePersona | null, allowed: ReadonlySet<string>, { cacheOnly = false }: { cacheOnly?: boolean } = {}): DockCounts {
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const lead = persona === 'admin' || persona === 'principal' || persona === 'vp' || persona === 'staff'
  const mode = useAttendanceMode()
  const classesNotMarked = useClassesNotMarkedCount(schoolId, lead ? 'school' : persona === 'teacher' ? 'mine' : null, mode)
  const staffCantSignIn = useStaffCantSignIn(schoolId, lead && (allowed.has('people') || allowed.has('people:staff')), !cacheOnly)
  const invoicesToIssue = useDraftInvoiceCount(schoolId, lead && allowed.has('finance:invoices'))
  const examsToPublish = useExamsToPublishCount(schoolId, lead && allowed.has('academics:exams'))
  // The accountant's Accounts place, and a leader's Finance lead.
  const accountsOverdue30 = useAccountsOverdue30Count(schoolId, persona === 'accountant' || (lead && allowed.has('finance:accounts')))
  return useMemo(
    () => ({ classesNotMarked, staffCantSignIn, invoicesToIssue, examsToPublish, accountsOverdue30 }),
    [classesNotMarked, staffCantSignIn, invoicesToIssue, examsToPublish, accountsOverdue30],
  )
}
