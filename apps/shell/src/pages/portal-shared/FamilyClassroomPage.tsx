/**
 * A family's class under their Today (errata E-14 for AC-08): /parent-portal/class/$sectionId
 * for a parent, /student-portal/class/$sectionId for a student. The page itself is Academics'
 * (`@edforge/academics/family`); the shell gates it on the class being one of the child's own,
 * and /academics stays staff-only.
 */
import { lazy, Suspense } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { useTranslation, loadNamespaces } from '@edforge/i18n'
import { LoadingScreen } from '../../components/layout/LoadingScreen'
import { AccessFallback } from '../../components/layout/AccessFallback'
import { useAppStore } from '../../stores/app.store'
import { useShell } from '../../lib/shell-context'
import { useStudentSections } from '../../hooks/useStudentSections'
import { useParentPortal } from '../parent-portal/ParentPortalLayout'
import { useStudentPortal } from '../student-portal/StudentPortalLayout'

const FamilyClassroom = lazy(() =>
  Promise.all([import('@edforge/academics/family'), loadNamespaces('academics')]).then(([module]) => module),
)

function OwnClass({ persona, studentId, schoolId, today }: { persona: 'parent' | 'student'; studentId: string; schoolId: string; today: string }) {
  const { t } = useTranslation('nav')
  const navigate = useNavigate()
  const { sectionId } = useParams({ strict: false }) as { sectionId: string }
  const { activeSchoolYear } = useShell()
  const { data: sections, isLoading } = useStudentSections(studentId, schoolId, { academicYearId: activeSchoolYear?.id })
  if (isLoading) return <LoadingScreen />
  if (!sections?.some((s) => s.sectionId === sectionId)) return <AccessFallback area="academics" />
  return (
    <Suspense fallback={<LoadingScreen />}>
      <FamilyClassroom
        sectionId={sectionId}
        persona={persona}
        childId={studentId}
        back={{ label: t('phoneTabs.today'), onPress: () => void navigate({ to: today }) }}
      />
    </Suspense>
  )
}

export function ParentClassroomPage() {
  const { activeChild } = useParentPortal()
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  if (!activeChild) return <AccessFallback area="academics" />
  return <OwnClass persona="parent" studentId={activeChild.studentId} schoolId={activeSchoolId ?? activeChild.schoolId} today="/parent-portal" />
}

export function StudentClassroomPage() {
  const { studentId } = useStudentPortal()
  const activeSchoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  if (!studentId) return <AccessFallback area="academics" />
  return <OwnClass persona="student" studentId={studentId} schoolId={activeSchoolId} today="/student-portal" />
}
