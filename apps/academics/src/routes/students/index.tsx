/**
 * Students module (/students): the school's students (the default tab), its
 * families (?tab=families: households, or &view=people for the parents and
 * guardians; the old ?tab=guardians opens the people view) and every
 * movement in and out this year (?tab=enrollments), in
 * components/school/students.
 */

import { useCallback } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { useResourcePermissions } from '@edforge/abac'
import { FileText, Plus, School, Upload, UserPlus } from 'lucide-react'
import { Card, PageActions, PageHero, SegmentedControl, Tabs, cn, useIsPhone, usePageActions } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores'
import { useAcademicsI18n } from '../../lib/i18n'
import { StudentsTab } from '../../components/school/students/StudentsTab'
import { PhoneStudents } from '../../components/school/students/PhoneStudents'
import { PhoneFamilies } from '../../components/school/students/phone/PhoneFamilies'
import { PhoneFamily } from '../../components/school/students/phone/PhoneFamily'
import { PhoneEnrollments } from '../../components/school/students/phone/PhoneEnrollments'
import { EnrollmentsTab } from '../../components/school/students/EnrollmentsTab'
import { FamiliesTab } from '../../components/school/students/FamiliesTab'
import { GuardiansTab } from '../../components/school/students/GuardiansTab'
import { STUDENTS_FAMILY_LIST, STUDENTS_STALE_MS } from '../../components/school/students/useStudentsData'
import { useFamilies } from '../../hooks/useFamily'
import type { StudentsModuleSearch } from '../../lib/school/students-search'
import { TabErrorBoundary } from '../../components/common/TabErrorBoundary'
import { useStudentTotal } from '../../hooks/useStudents'
import { useEnrolledThisYear } from '../../hooks/useAcademicsOverview'
import { schoolToday, useSchoolDate } from '@edforge/date-utils'
import { getSchoolContext } from '@edforge/config/school-context-channel'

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
  const isPhone = useIsPhone()
  const search = useSearch({ strict: false }) as StudentsModuleSearch
  if (!schoolId) return <NoSchoolGuard />
  if (isPhone) {
    // Guardians live inside a family on a phone, so the people view opens Families.
    if (search.tab === 'families') return search.family ? <PhoneFamily familyId={search.family} /> : <PhoneFamilies />
    if (search.tab === 'enrollments') return <PhoneEnrollments />
    return <PhoneStudents />
  }
  return <StudentsPage schoolId={schoolId} />
}

function StudentsPage({ schoolId }: { schoolId: string }) {
  const { t } = useAcademicsI18n()
  const perms = useResourcePermissions('students')
  const enrolled = useEnrolledThisYear(schoolId)
  const pending = useStudentTotal(schoolId, { status: 'pending' })
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as StudentsModuleSearch
  const families = useFamilies(schoolId, STUDENTS_FAMILY_LIST, { enabled: !!schoolId, staleTime: STUDENTS_STALE_MS })
  const active = search.tab ?? 'students'
  const { format } = useSchoolDate()
  const today = schoolToday(getSchoolContext().resolvedSettings?.timezone)
  const setTab = useCallback((tab: string) => navigate({ search: { tab: tab === 'students' ? undefined : tab } as never, replace: true }), [navigate])
  const setView = useCallback((view: string) => navigate({ search: { tab: 'families', view: view === 'people' ? 'people' : undefined } as never, replace: true }), [navigate])
  // A tablet in the hand: once the title is under the head, the head carries Import and Admit (kit `.ih-act`).
  usePageActions(
    perms.create
      ? [
          { label: t('school.students.importStudents'), icon: Upload, onPress: () => void navigate({ to: '/students/import' }) },
          { label: t('school.students.addStudent'), kind: 'filled', icon: UserPlus, onPress: () => void navigate({ to: '/students/new', search: {} as never }) },
        ]
      : null,
  )

  const tabs = [
    { id: 'students', label: <span className="inline-flex items-center gap-1.5">{t('school.students.tab')}</span>, count: enrolled.total ?? undefined },
    { id: 'families', label: <span className="inline-flex items-center gap-1.5">{t('school.students.families.tab')}</span>, count: families.data?.items?.length || undefined },
    { id: 'enrollments', label: <span className="inline-flex items-center gap-1.5">{t('school.students.enrollments.tab')}</span>, count: pending.data || undefined },
  ]

  return (
    <div className="min-h-full bg-[rgb(var(--background-primary))]">
      <div className="border-b border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] px-6 pt-4">
        <PageHero
          variant="page"
          title={t('school.students.title')}
          description={active === 'students' && enrolled.total !== null ? t('school.students.enrolledToday', { count: enrolled.total, date: format(today, 'weekday') }) : undefined}
          menu={
            perms.create && (
              <PageActions
                secondary={[
                  {
                    label: t('school.students.importStudents'),
                    icon: <Upload className="h-4 w-4" aria-hidden="true" />,
                    onSelect: () => void navigate({ to: '/students/import' }),
                    node: (
                      <Link to="/students/import" className={cn(ACTION, 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]')}>
                        <span className={cn(TILE, 'bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]')} aria-hidden="true"><Upload className="h-4 w-4" /></span>
                        {t('school.students.importStudents')}
                      </Link>
                    ),
                  },
                  {
                    label: t('school.students.reports'),
                    icon: <FileText className="h-4 w-4" aria-hidden="true" />,
                    onSelect: () => void navigate({ to: '/students/reports' }),
                    node: (
                      <Link to="/students/reports" className={cn(ACTION, 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]')}>
                        <span className={cn(TILE, 'bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]')} aria-hidden="true"><FileText className="h-4 w-4" /></span>
                        {t('school.students.reports')}
                      </Link>
                    ),
                  },
                ]}
                primary={
                  <Link to="/students/new" search={{} as never} className={cn(ACTION, 'max-lg:h-11 bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]')}>
                    <span className={cn(TILE, 'bg-[rgb(var(--on-tint)/0.2)]')} aria-hidden="true"><Plus className="h-4 w-4" strokeWidth={2.4} /></span>
                    {t('school.students.addStudent')}
                  </Link>
                }
              />
            )
          }
        />
        <Tabs className="min-w-0" variant="line" value={active} onChange={setTab} tabs={tabs} aria-label={t('school.students.title')} />
      </div>
      <div className="min-h-128 p-6" role="tabpanel" aria-label={active === 'students' ? t('school.students.tab') : t(`school.students.${active}.tab`)}>
        <AnimatePresence mode="wait">
          <motion.div key={active} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.15 }}>
            {active === 'enrollments' ? (
              <TabErrorBoundary tabName={t('school.students.enrollments.tab')}>
                <EnrollmentsTab />
              </TabErrorBoundary>
            ) : active === 'families' ? (
              <TabErrorBoundary tabName={t('school.students.families.tab')}>
                <div className="flex flex-col gap-4">
                  <SegmentedControl
                    className="w-fit"
                    value={search.view ?? 'households'}
                    onChange={setView}
                    aria-label={t('school.students.families.views')}
                    tabs={[
                      { id: 'households', label: t('school.students.families.households') },
                      { id: 'people', label: t('school.students.guardians.tab') },
                    ]}
                  />
                  {search.view === 'people' ? <GuardiansTab /> : <FamiliesTab />}
                </div>
              </TabErrorBoundary>
            ) : (
              <TabErrorBoundary tabName={t('school.students.tab')}>
                <StudentsTab />
              </TabErrorBoundary>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}
