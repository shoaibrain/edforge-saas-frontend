/**
 * The dock's badge counts (#756 §4.5, §11). The shell owns them and never
 * loads a module remote for one. Classes not marked and draft invoices are
 * read from what Today already loaded, with no request of their own; staff
 * who can't sign in is one small read with the first wave, for the school's
 * leaders. Accounts overdue more than 30 days has no source yet (the server
 * counts overdue invoices, not accounts), so Finance and Accounts carry no
 * badge; nor does Exams until Today reads results ready to publish.
 */
import { useMemo } from 'react'
import { useAppStore } from '../stores/app.store'
import { useClassesNotMarkedCount, useDraftInvoiceCount, useStaffCantSignIn } from './useHomeData'
import type { DockCounts } from '../lib/phone-dock'
import type { PhonePersona } from '../lib/phone-persona'

export function useDockCounts(persona: PhonePersona | null, allowed: ReadonlySet<string>): DockCounts {
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const lead = persona === 'admin' || persona === 'principal'
  const classesNotMarked = useClassesNotMarkedCount(schoolId, lead ? 'school' : persona === 'teacher' ? 'mine' : null)
  const staffCantSignIn = useStaffCantSignIn(schoolId, lead && (allowed.has('people') || allowed.has('people:staff')))
  const invoicesToIssue = useDraftInvoiceCount(schoolId, lead && allowed.has('finance:invoices'))
  return useMemo(() => ({ classesNotMarked, staffCantSignIn, invoicesToIssue }), [classesNotMarked, staffCantSignIn, invoicesToIssue])
}
