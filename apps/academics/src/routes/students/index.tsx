/**
 * Students module (/students): the school's students and the families behind
 * them (components/school/students). The Families and Enrollments tabs join
 * this row as they ship; until then Add student, Import students and Reports
 * open the existing pages.
 */

import { Link } from '@tanstack/react-router'
import { useResourcePermissions } from '@edforge/abac'
import { FileText, Plus, School, Upload } from 'lucide-react'
import { Card, Tabs, cn } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores'
import { useAcademicsI18n } from '../../lib/i18n'
import { StudentsTab } from '../../components/school/students/StudentsTab'
import { TabErrorBoundary } from '../../components/common/TabErrorBoundary'
import { useStudents, getTotalFromPages, flattenStudentPages } from '../../hooks'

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

const ACTION =
  'inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-xl pl-1.5 pr-3.5 text-sm font-semibold transition-transform hover:-translate-y-px hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const TILE = 'grid h-7 w-7 place-items-center rounded-lg'

export function StudentsModule() {
  const schoolId = useActiveSchoolId()
  if (!schoolId) return <NoSchoolGuard />
  return <StudentsPage schoolId={schoolId} />
}

function StudentsPage({ schoolId }: { schoolId: string }) {
  const { t } = useAcademicsI18n()
  const perms = useResourcePermissions('students')
  const { data } = useStudents({ schoolId, limit: 200 })
  const loaded = flattenStudentPages(data).filter((s) => s.status === 'active').length
  const total = getTotalFromPages(data)

  const tabs = [
    {
      id: 'students',
      label: <span className="inline-flex items-center gap-1.5">{t('school.students.tab')}</span>,
      count: total ?? (loaded || undefined),
    },
  ]

  return (
    <div className="min-h-full bg-[rgb(var(--background-primary))]">
      <h1 className="sr-only">{t('school.students.title')}</h1>
      <div className="flex flex-wrap items-end gap-3 border-b border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] px-6 pt-3">
        <Tabs className="min-w-0 flex-1" variant="line" value="students" onChange={() => undefined} tabs={tabs} aria-label={t('school.students.title')} />
        {perms.create && (
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Link to="/students/import/iemis" className={cn(ACTION, 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]')}>
              <span className={cn(TILE, 'bg-[rgb(var(--crayon-blue))] text-[rgb(var(--action-primary-fg))]')} aria-hidden="true"><Upload className="h-4 w-4" /></span>
              {t('school.students.importStudents')}
            </Link>
            <Link to="/reports/government" className={cn(ACTION, 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]')}>
              <span className={cn(TILE, 'bg-[rgb(var(--crayon-teal))] text-[rgb(var(--action-primary-fg))]')} aria-hidden="true"><FileText className="h-4 w-4" /></span>
              {t('school.students.reports')}
            </Link>
            <Link to="/students/enrollment" search={{ tab: 'registration' } as never} className={cn(ACTION, 'bg-[rgb(var(--crayon-violet))] text-[rgb(var(--action-primary-fg))]')}>
              <span className={cn(TILE, 'bg-[rgb(var(--action-primary-fg)/0.2)]')} aria-hidden="true"><Plus className="h-4 w-4" strokeWidth={2.4} /></span>
              {t('school.students.addStudent')}
            </Link>
          </div>
        )}
      </div>
      <div className="min-h-128 p-6" role="tabpanel" aria-label={t('school.students.tab')}>
        <TabErrorBoundary tabName={t('school.students.tab')}>
          <StudentsTab />
        </TabErrorBoundary>
      </div>
    </div>
  )
}

export default StudentsModule
