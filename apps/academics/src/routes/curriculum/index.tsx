/**
 * Curriculum module (/curriculum): the school's courses and their grades.
 *
 * - Courses: every course grouped by subject under one hero band
 *   (components/school/curriculum).
 * - Grade levels: the grade map, grades down and subjects across.
 * - Standards: what the tab will show once the school's framework can be
 *   imported (components/school/curriculum/StandardsTab).
 *
 * The `?tab=` URL is the source of truth.
 */

import { useCallback, useMemo } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { motion, AnimatePresence } from 'framer-motion'
import { useResourcePermissions } from '@edforge/abac'
import { BookOpen, Layers, Plus, ShieldCheck } from 'lucide-react'
import { Button, Tabs } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { useAllSchoolCourses } from '../../hooks/useCourses'
import { CoursesTab } from '../../components/school/curriculum/CoursesTab'
import { GradeMapTab } from '../../components/school/curriculum/GradeMapTab'
import { StandardsTab } from '../../components/school/curriculum/StandardsTab'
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
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const coursePerms = useResourcePermissions('courses')

  const search = useSearch({ strict: false }) as CurriculumModuleSearch
  const activeTab: CurriculumTab = search.tab ?? 'courses'
  const setActiveTab = useCallback(
    (tab: CurriculumTab) => navigate({ search: { tab: tab === 'courses' ? undefined : tab } as never, replace: true }),
    [navigate],
  )

  const { courses, isLoading } = useAllSchoolCourses(schoolId)
  const activeCount = useMemo(() => courses.filter((c) => c.isActive !== false).length, [courses])

  const tabItems = TABS.map((tab) => ({
    id: tab.id,
    label: (
      <span className="inline-flex items-center gap-1.5">
        <tab.icon className={activeTab === tab.id ? 'h-4 w-4' : 'h-4 w-4 opacity-70'} aria-hidden="true" />
        {t(tab.labelKey)}
        {tab.id === 'standards' && (
          <span className="inline-flex h-5 items-center rounded-md bg-[rgb(var(--background-tertiary))] px-1.5 text-2xs font-semibold text-[rgb(var(--text-secondary))]">
            {t('school.curriculum.soon')}
          </span>
        )}
      </span>
    ),
    count: tab.id === 'courses' && !isLoading ? activeCount : undefined,
  }))
  const activeTabLabel = t(TABS.find((x) => x.id === activeTab)?.labelKey ?? 'curriculumModule.tabs.courses')

  return (
    <div className="min-h-full bg-[rgb(var(--background-primary))]">
      <h1 className="sr-only">{t('school.curriculum.title')}</h1>

      <div className="flex items-end gap-3 border-b border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] px-6 pt-3">
        <Tabs
          className="min-w-0 flex-1"
          variant="line"
          value={activeTab}
          onChange={(v) => setActiveTab(v as CurriculumTab)}
          tabs={tabItems}
          aria-label={t('school.curriculum.title')}
        />
        {coursePerms.create && (
          <Button size="sm" className="mb-2" onClick={() => navigate({ to: '/curriculum/create' })}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {t('curriculumModule.actions.addCourse')}
          </Button>
        )}
      </div>

      <div className="min-h-128 p-6" role="tabpanel" aria-label={activeTabLabel}>
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.15 }}
          >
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
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

export default CurriculumModule
