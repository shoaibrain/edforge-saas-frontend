import { useAppStore } from '../../stores/app.store'
import { PortalClassPage } from '../portal-shared/PortalClassPage'
import { useStudentPortal } from './StudentPortalLayout'

export default function StudentClassroomPage() {
  const { studentId, studentProfile } = useStudentPortal()
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  return <PortalClassPage studentId={studentId} schoolId={activeSchoolId ?? studentProfile.schoolId} home="/student-portal" />
}
