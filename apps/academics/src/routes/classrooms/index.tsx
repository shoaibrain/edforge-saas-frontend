/**
 * Classes (/classrooms, AC-07): one table grouped by grade for the leads and
 * the counsellor, a card per class for a teacher (`ClassesPage`).
 *
 * Attendance lives on the Overview register and each class; the gradebook
 * became Enter marks. Two pages keep this URL without a tab until Settings
 * takes them (D4): `?tab=policies` (grading policies) and
 * `?tab=attendance&mode=report` (the monthly report the Overview links to;
 * the bare `?tab=attendance` lands on the Overview).
 */
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronLeft } from 'lucide-react'
import { usePermission } from '@edforge/abac'
import { PageShell, cn, focusRing } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { PoliciesTab } from '../../components/school/policies/PoliciesTab'
import { AttendanceTab } from '../../components/school/attendance/AttendanceTab'
import { TabErrorBoundary } from '../../components/common/TabErrorBoundary'
import { ClassesDeniedPage, ClassesPage } from '../../components/school/classes/ClassesPage'
import { useAcademicsI18n } from '../../lib/i18n'
import type { ClassroomsModuleSearch } from '../../lib/school/classrooms-search'

export function ClassroomsModule() {
  const schoolId = useActiveSchoolId() || undefined
  const canView = usePermission('view', 'scheduling', schoolId)
  const search = useSearch({ strict: false }) as ClassroomsModuleSearch
  if (!canView) return <ClassesDeniedPage />
  if (search.tab === 'attendance') return <AttendanceTab />
  if (search.tab === 'policies') return <PoliciesPage />
  return <ClassesPage />
}

function PoliciesPage() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  return (
    <PageShell as="div" variant="settings" className="flex flex-col gap-4">
      <button
        type="button"
        onClick={() => void navigate({ to: '/classrooms', search: {} as never })}
        className={cn('-ms-1 inline-flex min-h-11 items-center gap-0.5 self-start rounded-lg text-base text-tint-ink', focusRing)}
      >
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        {t('classes.back')}
      </button>
      <h1 className="m-0 font-display text-3xl font-bold leading-9 text-text-primary">{t('classes.policies')}</h1>
      <TabErrorBoundary tabName={t('classes.policies')}>
        <PoliciesTab />
      </TabErrorBoundary>
    </PageShell>
  )
}
