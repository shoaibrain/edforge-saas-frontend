/** A student's own scores. */
import { useEffect } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useAppStore } from '../../stores/app.store'
import { useShell } from '../../lib/shell-context'
import { MyScores } from '../portal-shared/MyScores'
import { useStudentPortal } from './StudentPortalLayout'

export default function StudentScoresPage() {
  const { studentId, studentProfile } = useStudentPortal()
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? studentProfile.schoolId
  const { activeSchoolYear } = useShell()
  const navigate = useNavigate()
  const { t } = useTranslation('portal')
  const title = String(t('myScores.title'))
  const today = String(t('myScores.back'))
  // The breadcrumb reads as drawn, "Today › Your scores", at the address the page borrows.
  useEffect(() => {
    for (const [segment, label] of [['student-portal', today], ['grades', title]]) window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment, label } }))
  }, [today, title])
  return <MyScores studentId={studentId} schoolId={schoolId} academicYearId={activeSchoolYear?.id} onBack={() => void navigate({ to: '/student-portal' })} />
}
