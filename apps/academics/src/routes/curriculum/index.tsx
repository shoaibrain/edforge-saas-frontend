/**
 * Curriculum module (/curriculum): the school's courses and their grades.
 *
 * - Courses: every course grouped by subject under one hero band
 *   (components/school/curriculum).
 * - Grade levels: grades with their courses and students.
 * - Standards: empty until the school's framework can be imported.
 *
 * The `?tab=` URL is the source of truth.
 */

import { useCallback, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { motion, AnimatePresence } from 'framer-motion'
import { useResourcePermissions } from '@edforge/abac'
import { BookOpen, Layers, Plus, ShieldCheck } from 'lucide-react'
import { Button, Tabs } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { useCurrentAcademicYear } from '../../hooks/useSchool'
import { useAcademicsOverview } from '../../hooks/useAcademicsOverview'
import { useAllSchoolCourses } from '../../hooks/useCourses'
import { CoursesTab } from '../../components/school/curriculum/CoursesTab'
import { CourseDrawer } from '../../components/curriculum/CourseDrawer'
import { GradeLevelsTab } from '../../components/curriculum/GradeLevelsTab'
import { TabErrorBoundary } from '../../components/common/TabErrorBoundary'
import { useAcademicsI18n } from '../../lib/i18n'
import type { CurriculumModuleSearch } from '../../lib/school/curriculum-search'
import type { CourseResponseDto } from '@aibrains/shared-types'

type CurriculumTab = NonNullable<CurriculumModuleSearch['tab']>

const TABS: { id: CurriculumTab; labelKey: string; icon: typeof BookOpen }[] = [
  { id: 'courses', labelKey: 'curriculumModule.tabs.courses', icon: BookOpen },
  { id: 'grade-levels', labelKey: 'curriculumModule.tabs.gradeLevels', icon: Layers },
  { id: 'standards', labelKey: 'curriculumModule.tabs.standards', icon: ShieldCheck },
]

function StandardsContent() {
  const { t } = useAcademicsI18n()
  return (
    <div className="flex min-h-80 flex-col items-center justify-center text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-xl bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]">
        <ShieldCheck className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="mb-1.5 text-sm font-medium text-[rgb(var(--text-primary))]">{t('curriculumModule.standards.title')}</h3>
      <p className="max-w-80 text-xs leading-normal text-[rgb(var(--text-tertiary))]">{t('curriculumModule.standards.description')}</p>
    </div>
  )
}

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

  const { data: currentYear, isLoading: yearLoading } = useCurrentAcademicYear(schoolId)
  const overview = useAcademicsOverview(schoolId || null, currentYear?.yearId)

  const [drawerCourse, setDrawerCourse] = useState<CourseResponseDto | null>(null)

  const tabItems = TABS.map((tab) => ({
    id: tab.id,
    label: (
      <span className="inline-flex items-center gap-1.5">
        <tab.icon className={activeTab === tab.id ? 'h-4 w-4' : 'h-4 w-4 opacity-70'} aria-hidden="true" />
        {t(tab.labelKey)}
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
                <GradeLevelsTab
                  courses={courses}
                  isLoading={isLoading}
                  onViewCourse={setDrawerCourse}
                  schoolId={schoolId}
                  enrollmentByGradeLevel={overview.enrollmentByGradeLevel}
                  enrollmentLoading={yearLoading || overview.isLoading}
                  hasCurrentAY={!!currentYear?.yearId}
                />
              </TabErrorBoundary>
            )}
            {activeTab === 'standards' && <StandardsContent />}
          </motion.div>
        </AnimatePresence>
      </div>

      <CourseDrawer open={!!drawerCourse} onClose={() => setDrawerCourse(null)} course={drawerCourse} />
    </div>
  )
}

export default CurriculumModule
