/**
 * Students (/students): the school's students in one list (AC-03,
 * components/school/students/StudentsList). The Enrollments, Families and
 * Guardians tabs are gone (D2): families and guardians open from a student's
 * record.
 */
import { School } from 'lucide-react'
import { Card } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores'
import { useAcademicsI18n } from '../../lib/i18n'
import { StudentsList } from '../../components/school/students/StudentsList'

function NoSchoolGuard() {
  const { t } = useAcademicsI18n()
  return (
    <div className="mx-auto max-w-6xl pb-12 pt-16">
      <Card className="mx-auto max-w-lg border-border-secondary p-8 text-center">
        <div className="mb-4 inline-flex rounded-2xl bg-[rgb(var(--state-info-bg)/0.18)] p-3">
          <School className="h-7 w-7 text-[rgb(var(--action-secondary-fg))]" />
        </div>
        <h2 className="text-lg font-bold text-text-primary">{t('studentsModule.noSchool.title')}</h2>
        <p className="mt-1.5 text-sm text-text-secondary">{t('studentsModule.noSchool.description')}</p>
      </Card>
    </div>
  )
}

export function StudentsModule() {
  const schoolId = useActiveSchoolId()
  if (!schoolId) return <NoSchoolGuard />
  return <StudentsList schoolId={schoolId} />
}
