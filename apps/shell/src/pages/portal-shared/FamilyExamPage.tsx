/**
 * /academics/exams/:examId for someone who isn't staff: a student reads their
 * own scores there, whatever the id. A parent reads a child's under the family
 * portal.
 */
import { Navigate } from '@tanstack/react-router'
import { AccessFallback } from '../../components/layout/AccessFallback'
import { portalPersona } from '../../lib/phone-persona'
import { useAppStore } from '../../stores/app.store'
import { useAuthStore } from '../../stores/auth.store'
import StudentPortalLayout from '../student-portal/StudentPortalLayout'
import StudentScoresPage from '../student-portal/StudentScoresPage'

export default function FamilyExamPage() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const persona = portalPersona(user, schoolId)
  if (persona === 'parent') return <Navigate to="/parent-portal/grades" search={{ view: 'scores' } as never} replace />
  if (persona !== 'student') return <AccessFallback area="academics" />
  return (
    <StudentPortalLayout>
      <StudentScoresPage />
    </StudentPortalLayout>
  )
}
