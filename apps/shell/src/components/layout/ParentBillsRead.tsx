/**
 * A parent's bills, read for the frame's figure on Fees (the design carries it on every page). The reads Today and Fees
 * make, under the same keys, so a page that has them asks nothing more.
 */
import { v2FrameOn, v2Role } from '../../config/nav-v2'
import { useAllStudentInvoices } from '../../hooks/useAllStudentInvoices'
import { useMyChildren } from '../../pages/v2/today/useParentToday'
import { useAppStore } from '../../stores/app.store'
import { useAuthStore } from '../../stores/auth.store'

export function ParentBillsRead() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  if (!schoolId || !v2FrameOn() || v2Role(user, schoolId) !== 'parent') return null
  return <Children schoolId={schoolId} />
}

function Children({ schoolId }: { schoolId: string }) {
  const { children } = useMyChildren(schoolId)
  return children.map((child) => <Bills key={child.studentId} schoolId={schoolId} studentId={child.studentId} />)
}

function Bills({ schoolId, studentId }: { schoolId: string; studentId: string }) {
  useAllStudentInvoices(schoolId, studentId)
  return null
}
