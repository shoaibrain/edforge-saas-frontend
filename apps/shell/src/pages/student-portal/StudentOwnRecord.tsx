/**
 * The student's own pages under their Today (errata E-14): Academics draws
 * them (`@edforge/academics/family`) and the shell only says whose they are.
 * /academics stays staff-only.
 */
import { lazy, Suspense } from 'react'
import { loadNamespaces } from '@edforge/i18n'
import { LoadingScreen } from '../../components/layout/LoadingScreen'
import { AccessFallback } from '../../components/layout/AccessFallback'
import { useStudentPortal } from './StudentPortalLayout'

const load = () => Promise.all([import('@edforge/academics/family'), loadNamespaces('academics')])
const FamilyRecord = lazy(() => load().then(([m]) => ({ default: m.FamilyRecord })))
const FamilySchedule = lazy(() => load().then(([m]) => ({ default: m.FamilySchedule })))

function StudentRecordTab({ tab }: { tab: 'results' | 'attendance' }) {
  const { studentId } = useStudentPortal()
  if (!studentId) return <AccessFallback area="academics" />
  return (
    <Suspense fallback={<LoadingScreen />}>
      <FamilyRecord studentId={studentId} tab={tab} />
    </Suspense>
  )
}

export function StudentSchedulePage() {
  const { studentId } = useStudentPortal()
  if (!studentId) return <AccessFallback area="academics" />
  return (
    <Suspense fallback={<LoadingScreen />}>
      <FamilySchedule studentId={studentId} />
    </Suspense>
  )
}

export const StudentGradesPage = () => <StudentRecordTab tab="results" />
export const StudentAttendancePage = () => <StudentRecordTab tab="attendance" />
