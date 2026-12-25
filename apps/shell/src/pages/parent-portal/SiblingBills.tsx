/** The frame's figure on Fees counts every child's open bills; the page reads only the child on screen. */
import { useAllStudentInvoices } from '../../hooks/useAllStudentInvoices'

function Read({ schoolId, studentId }: { schoolId: string; studentId: string }) {
  useAllStudentInvoices(schoolId, studentId)
  return null
}

export function SiblingBills({ schoolId, studentIds }: { schoolId: string; studentIds: string[] }) {
  return studentIds.map((id) => <Read key={id} schoolId={schoolId} studentId={id} />)
}
