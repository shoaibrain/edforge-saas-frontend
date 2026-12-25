/**
 * Curriculum module (/curriculum): the school's courses and their grades.
 *
 * - Courses: every course grouped by subject under one hero band
 *   (components/school/curriculum).
 * - Grade levels: the grade map, grades down and subjects across.
 * - Standards: the school's learning standards by subject and grade, and the
 *   standards each course covers (components/school/curriculum/StandardsTab).
 *
 * The `?tab=` URL is the source of truth. On a phone the Courses
 * tab is a plain list (CU-1, `PhoneCurriculum`).
 *
 * Curriculum is a linked page, not a place (P-3 `curriculum`, S10-04): it
 * opens from the Academics overview's head, its own head leads back with
 * "‹ Academics" at every width, and the sidebar keeps Overview lit.
 */

import { useCallback } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { usePermission, useResourcePermissions } from '@edforge/abac'
import { BookOpen, Layers, Plus, ShieldCheck } from 'lucide-react'
import { localDigits } from '@edforge/date-utils'
import { PageHero, Tabs, useIsPhone } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { useCourseTotal } from '../../hooks/useCourses'
import { CoursesTab } from '../../components/school/curriculum/CoursesTab'
import { GradeMapTab } from '../../components/school/curriculum/GradeMapTab'
import { StandardsTab } from '../../components/school/curriculum/StandardsTab'
import { PhoneCurriculum } from '../../components/school/curriculum/PhoneCurriculum'
import { TabErrorBoundary } from '../../components/common/TabErrorBoundary'
import { ScreenNoAccess } from '../../components/common/ScreenNoAccess'
import { useAcademicsI18n } from '../../lib/i18n'
import type { CurriculumModuleSearch } from '../../lib/school/curriculum-search'

type CurriculumTab = NonNullable<CurriculumModuleSearch['tab']>

const TABS: { id: CurriculumTab; labelKey: string; icon: typeof BookOpen }[] = [
  { id: 'courses', labelKey: 'curriculumModule.tabs.courses', icon: BookOpen },
  { id: 'grade-levels', labelKey: 'curriculumModule.tabs.gradeLevels', icon: Layers },
  { id: 'standards', labelKey: 'curriculumModule.tabs.standards', icon: ShieldCheck },
]

export function CurriculumModule() {
  const canView = usePermission('view', 'courses', useActiveSchoolId() || undefined)
  if (!canView) return <ScreenNoAccess screen="curriculum" />
  return <CurriculumScreen />
}

function CurriculumScreen() {
  const phone = useIsPhone()
  const search = useSearch({ strict: false }) as CurriculumModuleSearch
  return phone && (search.tab ?? 'courses') === 'courses' ? <PhoneCurriculum /> : <CurriculumTabs />
}

function CurriculumTabs() {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const coursePerms = useResourcePermissions('courses')

  const search = useSearch({ strict: false }) as CurriculumModuleSearch
  const activeTab: CurriculumTab = search.tab ?? 'courses'
  const setActiveTab = useCallback(
    (tab: CurriculumTab) => navigate({ search: { tab: tab === 'courses' ? undefined : tab } as never, replace: true }),
    [navigate],
  )

  const activeCount = useCourseTotal(schoolId, { isActive: true }).data

  const tabItems = TABS.map((tab) => ({
    id: tab.id,
    label: (
      <span className="inline-flex items-center gap-1.5">
        <tab.icon className={activeTab === tab.id ? 'h-4 w-4' : 'h-4 w-4 opacity-70'} aria-hidden="true" />
        {t(tab.labelKey)}
      </span>
    ),
    count: tab.id === 'courses' && activeCount ? activeCount : undefined,
  }))
  const activeTabLabel = t(TABS.find((x) => x.id === activeTab)?.labelKey ?? 'curriculumModule.tabs.courses')

  return (
    <div className="min-h-full bg-[rgb(var(--background-primary))]">
      <div className="border-b border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] px-4 pt-3 sm:px-6">
        <PageHero
          variant="page"
          className="pb-1 md:pb-1"
          back={{ label: t('curriculumModule.back'), href: '/academics', onClick: () => void navigate({ to: '/', search: {} as never }), everyWidth: true }}
          title={t('school.curriculum.title')}
          description={activeCount ? t('curriculumModule.count', { count: activeCount, n: localDigits(formatNumber(activeCount), i18n.language) }) : undefined}
          primary={
            // With no course yet the empty state carries Add a course itself.
            activeTab === 'courses' && coursePerms.create && activeCount !== 0
              ? { label: t('curriculumModule.actions.addCourse'), icon: <Plus className="h-4 w-4" aria-hidden="true" />, onClick: () => void navigate({ to: '/curriculum/create' }) }
              : undefined
          }
        />
        <Tabs
          className="min-w-0 flex-1"
          variant="line"
          value={activeTab}
          onChange={(v) => setActiveTab(v as CurriculumTab)}
          tabs={tabItems}
          aria-label={t('school.curriculum.title')}
        />
      </div>

      <div className="min-h-128 p-6" role="tabpanel" aria-label={activeTabLabel}>
        <div key={activeTab}>
            {activeTab === 'courses' && (
              <TabErrorBoundary tabName={t('curriculumModule.tabs.courses')}>
                <CoursesTab />
              </TabErrorBoundary>
            )}
            {activeTab === 'grade-levels' && (
              <TabErrorBoundary tabName={t('curriculumModule.tabs.gradeLevels')}>
                <GradeMapTab />
              </TabErrorBoundary>
            )}
            {activeTab === 'standards' && (
              <TabErrorBoundary tabName={t('curriculumModule.tabs.standards')}>
                <StandardsTab />
              </TabErrorBoundary>
            )}
        </div>
      </div>
    </div>
  )
}
