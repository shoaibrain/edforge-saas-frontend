/** A child's scores, as their family reads them. */
import { useNavigate } from '@tanstack/react-router'
import { usePortalCurrentAcademicYear } from '../../hooks/usePortalCurrentAcademicYear'
import { useAppStore } from '../../stores/app.store'
import { useShell } from '../../lib/shell-context'
import { MyScores } from '../portal-shared/MyScores'
import { NoActiveChild } from '../portal-shared/NoActiveChild'
import { useParentPortal } from './ParentPortalLayout'

export default function ParentScoresPage() {
  const { activeChild } = useParentPortal()
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const { activeSchoolYear, activeSchool } = useShell()
  const schoolId = activeSchoolId ?? activeChild?.schoolId ?? ''
  const year = usePortalCurrentAcademicYear(schoolId)
  const navigate = useNavigate()
  if (!activeChild) return <NoActiveChild />
  return <MyScores studentId={activeChild.studentId} childName={activeChild.firstName} schoolId={schoolId} academicYearId={activeSchoolYear?.id ?? year.data?.id} retryYear={!activeSchoolYear && year.isError ? () => void year.refetch() : undefined} gradeLevel={activeChild.gradeLevel} schoolName={activeSchool?.name} onBack={() => void navigate({ to: '/parent-portal' })} />
}
