/**
 * The old Enrollment page (/students/enrollment), kept as the
 * `./EnrollmentModule` Module Federation expose: its tabs moved to Add student
 * (?tab=registration, the old default) and Students › Enrollments
 * (?tab=dashboard).
 */
import { Navigate, useSearch } from '@tanstack/react-router'

export function EnrollmentModule() {
  const { tab } = useSearch({ strict: false }) as { tab?: string }
  if (tab === 'dashboard' || tab === 'records') return <Navigate to="/students" search={{ tab: 'enrollments' } as never} replace />
  return <Navigate to="/students/new" search={{} as never} replace />
}

export default EnrollmentModule
