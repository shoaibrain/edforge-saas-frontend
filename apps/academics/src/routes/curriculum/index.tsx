/**
 * Curriculum module (/curriculum): the school's courses and their grades.
 *
 * - Courses: every course grouped by subject under one hero band
 *   (components/school/curriculum).
 * - Grade levels: the grade map, grades down and subjects across.
 * - Standards: the school's learning standards by subject and grade, and the
 *   standards each course covers (components/school/curriculum/StandardsTab).
 *
 * The `?tab=` URL is the source of truth. On an upright phone the Courses
 * tab is a plain list (CU-1, `PhoneCurriculum`).
 *
 * Curriculum is a linked page, not a place (P-3 `curriculum`, S10-04): it
 * opens from the Academics overview's head, its own head leads back with
 * "‹ Academics" at every width, and the sidebar keeps Overview lit.
 */

import { useCallback } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useResourcePermissions } from '@edforge/abac'
import { BookOpen, Layers, Plus, ShieldCheck } from 'lucide-react'
import { localDigits } from '@edforge/date-utils'
import { Tabs, useIsPhonePortrait } from '@edforge/ui'
import { AcademicsPage } from '../../components/common'
import { useActiveSchoolId } from '../../stores/app.store'
import { useCourseTotal } from '../../hooks/useCourses'
import { CoursesTab } from '../../components/school/curriculum/CoursesTab'
import { GradeMapTab } from '../../components/school/curriculum/GradeMapTab'
import { StandardsTab } from '../../components/school/curriculum/StandardsTab'
import { PhoneCurriculum } from '../../components/school/curriculum/PhoneCurriculum'
import { TabErrorBoundary } from '../../components/common/TabErrorBoundary'
import { useAcademicsI18n } from '../../lib/i18n'
import type { CurriculumModuleSearch } from '../../lib/school/curriculum-search'

type CurriculumTab = NonNullable<CurriculumModuleSearch['tab']>

const TABS: { id: CurriculumTab; labelKey: string; icon: typeof BookOpen }[] = [
  { id: 'courses', labelKey: 'curriculumModule.tabs.courses', icon: BookOpen },
  { id: 'grade-levels', labelKey: 'curriculumModule.tabs.gradeLevels', icon: Layers },
  { id: 'standards', labelKey: 'curriculumModule.tabs.standards', icon: ShieldCheck },
]

export function CurriculumModule() {
  const portrait = useIsPhonePortrait()
  const search = useSearch({ strict: false }) as CurriculumModuleSearch
  return portrait && (search.tab ?? 'courses') === 'courses' ? <PhoneCurriculum /> : <CurriculumTabs />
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
    count: tab.id === 'courses' && typeof activeCount === 'number' ? activeCount : undefined,
  }))
  const activeTabLabel = t(TABS.find((x) => x.id === activeTab)?.labelKey ?? 'curriculumModule.tabs.courses')

  return (
    <AcademicsPage
      kind="pushed"
      title={t('school.curriculum.title')}
      sub={typeof activeCount === 'number' ? t('curriculumModule.count', { count: activeCount, n: localDigits(formatNumber(activeCount), i18n.language) }) : undefined}
      back={{ label: t('curriculumModule.back'), href: '/academics', onPress: () => void navigate({ to: '/', search: {} as never }) }}
      action={activeTab === 'courses' && coursePerms.create ? { label: t('curriculumModule.actions.addCourse'), icon: Plus, onPress: () => void navigate({ to: '/curriculum/create' }) } : undefined}
      wide
    >
      <Tabs
        className="min-w-0"
        variant="line"
        value={activeTab}
        onChange={(v) => setActiveTab(v as CurriculumTab)}
        tabs={tabItems}
        aria-label={t('school.curriculum.title')}
      />

      <div className="min-h-128 pt-6" role="tabpanel" aria-label={activeTabLabel}>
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
    </AcademicsPage>
  )
}
