/** A student's own scores. */
import { useNavigate } from '@tanstack/react-router'
import { useAppStore } from '../../stores/app.store'
import { useShell } from '../../lib/shell-context'
import { MyScores } from '../portal-shared/MyScores'
import { useStudentPortal } from './StudentPortalLayout'

export default function StudentScoresPage() {
  const { studentId, studentProfile } = useStudentPortal()
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? studentProfile.schoolId
  const { activeSchoolYear, activeSchool } = useShell()
  const navigate = useNavigate()
  return <MyScores studentId={studentId} schoolId={schoolId} academicYearId={activeSchoolYear?.id} gradeLevel={studentProfile.gradeLevel} schoolName={activeSchool?.name} onBack={() => void navigate({ to: '/home' })} />
}
