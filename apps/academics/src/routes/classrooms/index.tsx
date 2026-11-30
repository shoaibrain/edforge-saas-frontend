/**
 * Classrooms module (/classrooms): the school-wide classroom tabs.
 *
 * - Classrooms: every classroom of a year as cards or a grouped list, under
 *   one hero band (components/school/classrooms).
 * - Gradebook: every classroom's marks for a term, and insights
 *   (components/school/gradebook).
 * - Grading policies: the default policy, others, Try a score and the
 *   full-page editor (components/school/policies).
 * - Attendance: the school's day, classrooms today and patterns
 *   (components/school/attendance).
 *
 * The `?tab=` URL is the source of truth; old `?tab=overview` links land on
 * Classrooms.
 */

import { useCallback } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { motion, AnimatePresence } from 'framer-motion'
import { useResourcePermissions } from '@edforge/abac'
import { School, BookCheck, Settings, ClipboardCheck, Plus } from 'lucide-react'
import { Button, Tabs, useIsPhone } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { useAllSchoolSections } from '../../hooks/useSections'
import { useCurrentAcademicYear } from '../../hooks'
import { PoliciesTab } from '../../components/school/policies/PoliciesTab'
import { ClassroomsTab } from '../../components/school/classrooms/ClassroomsTab'
import { PhoneClassrooms } from '../../components/school/classrooms/PhoneClassrooms'
import { GradebookTab } from '../../components/school/gradebook/GradebookTab'
import { AttendanceTab } from '../../components/school/attendance/AttendanceTab'
import { TabErrorBoundary } from '../../components/common/TabErrorBoundary'
import { AnimatedIcon, type IconName } from '@edforge/ui/motion'
import { useAcademicsI18n } from '../../lib/i18n'

type ClassroomTabId = 'classrooms' | 'gradebook' | 'policies' | 'attendance'

const TABS: { id: ClassroomTabId; labelKey: string; icon: typeof School }[] = [
  { id: 'classrooms', labelKey: 'school.tabs.classrooms', icon: School },
  { id: 'gradebook', labelKey: 'classrooms.tabs.gradebook', icon: BookCheck },
  { id: 'policies', labelKey: 'school.tabs.policies', icon: Settings },
  { id: 'attendance', labelKey: 'classrooms.tabs.attendance', icon: ClipboardCheck },
]

const VALID_TABS = new Set<string>(TABS.map((t) => t.id))

// Signature glyph per tab (clean counterparts only); unmapped tabs stay static.
const TAB_SIGNATURE: Partial<Record<ClassroomTabId, IconName>> = {
  classrooms: 'overview',
  policies: 'settings',
  attendance: 'attendance',
}


// ============================================================================
// CLASSROOMS MODULE (main export)
// ============================================================================

export function ClassroomsModule() {
  const isPhone = useIsPhone()
  const search = useSearch({ strict: false }) as { tab?: string; mode?: string }
  const tab = search.tab || 'classrooms'
  // Phones get the list and the attendance board as their own screens, without the tab strip.
  if (isPhone && tab === 'classrooms') return <PhoneClassrooms />
  if (isPhone && tab === 'attendance') {
    return search.mode === 'report' ? <AttendanceTab /> : <div className="min-h-full bg-[rgb(var(--background-primary))] px-4 pb-8 pt-3"><AttendanceTab /></div>
  }
  return <ClassroomsPage />
}

function ClassroomsPage() {
  const navigate = useNavigate()
  const schedPerms = useResourcePermissions('scheduling')
  const schoolId = useActiveSchoolId() || ''
  const { t } = useAcademicsI18n()

  const { data: currentYear } = useCurrentAcademicYear(schoolId)
  // Counted from the list the tab shows: the server's total is a page count for a teacher's own classrooms.
  const { sections, isLoading: sectionsLoading } = useAllSchoolSections(schoolId, currentYear?.yearId)
  const sectionCount = sectionsLoading ? undefined : sections.length

  const search = useSearch({ strict: false }) as { tab?: string }
  const rawTab = search?.tab || 'classrooms'
  const activeTab: ClassroomTabId = VALID_TABS.has(rawTab) ? (rawTab as ClassroomTabId) : 'classrooms'

  const setActiveTab = useCallback(
    (tab: ClassroomTabId) => {
      navigate({ search: { tab: tab === 'classrooms' ? undefined : tab } as never, replace: true })
    },
    [navigate],
  )

  const tabItems = TABS.map((tab) => ({
    id: tab.id,
    label: (
      <span className="inline-flex items-center gap-1.5">
        <AnimatedIcon
          name={TAB_SIGNATURE[tab.id]}
          icon={tab.icon}
          size={16}
          applyAccent={false}
          className={activeTab === tab.id ? 'opacity-100' : 'opacity-70'}
        />
        {t(tab.labelKey)}
      </span>
    ),
    count: tab.id === 'classrooms' ? sectionCount : undefined,
  }))
  const activeTabLabel = t(TABS.find((x) => x.id === activeTab)?.labelKey ?? 'school.tabs.classrooms')

  return (
    <div className="min-h-full bg-[rgb(var(--background-primary))]">
      <h1 className="sr-only">{t('classrooms.pageTitle')}</h1>

      <div className="flex items-end gap-3 border-b border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] px-6 pt-3">
        <Tabs
          className="min-w-0 flex-1"
          variant="line"
          value={activeTab}
          onChange={(v) => setActiveTab(v as ClassroomTabId)}
          tabs={tabItems}
          aria-label={t('classrooms.aria.tabs')}
        />
        {schedPerms.create && (
          <Button size="sm" className="mb-2" onClick={() => navigate({ to: '/classrooms/create' })}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {t('school.classrooms.newClassroom')}
          </Button>
        )}
      </div>

      <div className="p-6 min-h-128" role="tabpanel" aria-label={activeTabLabel}>
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.15 }}
          >
            {activeTab === 'classrooms' && (
              <TabErrorBoundary tabName={t('school.tabs.classrooms')}>
                <ClassroomsTab />
              </TabErrorBoundary>
            )}

            {activeTab === 'gradebook' && (
              <TabErrorBoundary tabName={t('classrooms.tabs.gradebook')}>
                <GradebookTab />
              </TabErrorBoundary>
            )}

            {activeTab === 'policies' && (
              <TabErrorBoundary tabName={t('school.tabs.policies')}>
                <PoliciesTab />
              </TabErrorBoundary>
            )}

            {activeTab === 'attendance' && (
              <TabErrorBoundary tabName={t('classrooms.tabs.attendanceBoard')}>
                <AttendanceTab />
              </TabErrorBoundary>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

export default ClassroomsModule
