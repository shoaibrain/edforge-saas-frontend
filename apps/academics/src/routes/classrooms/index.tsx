/**
 * Classrooms module (/classrooms): the school-wide classroom tabs.
 *
 * - Classrooms: every classroom of a year as a table (or cards), under
 *   one hero band (components/school/classrooms).
 * - Gradebook: every classroom's marks for a term, and insights
 *   (components/school/gradebook).
 * - Grading policies: the default policy, others, Try a score and the
 *   full-page editor (components/school/policies).
 *
 * The `?tab=` URL is the source of truth; old `?tab=overview` links land on
 * Classrooms. `?tab=attendance` is a legacy entry (S10-01): the attendance
 * board lives on the Academics overview, so it lands there, and only its
 * monthly report (`&mode=report`) is still a page here.
 */

import { useCallback } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useIsSchoolLead, usePermission, useResourcePermissions } from '@edforge/abac'
import { School, BookCheck, ClipboardCheck, Settings, Plus } from 'lucide-react'
import { Button, ListState, PageHero, Tabs, useIsPhone } from '@edforge/ui'
import { schoolToday, useSchoolDate } from '@edforge/date-utils'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { useActiveSchoolId } from '../../stores/app.store'
import { useAllSchoolSections } from '../../hooks/useSections'
import { useCurrentAcademicYear } from '../../hooks'
import { PoliciesTab } from '../../components/school/policies/PoliciesTab'
import { ClassroomsTab } from '../../components/school/classrooms/ClassroomsTab'
import { PhoneClassrooms } from '../../components/school/classrooms/PhoneClassrooms'
import { GradebookTab } from '../../components/school/gradebook/GradebookTab'
import { AttendanceTab } from '../../components/school/attendance/AttendanceTab'
import { TabErrorBoundary } from '../../components/common/TabErrorBoundary'
import { ScreenNoAccess } from '../../components/common/ScreenNoAccess'
import { AnimatedIcon, type IconName } from '@edforge/ui/motion'
import { useAcademicsI18n } from '../../lib/i18n'

type ClassroomTabId = 'classrooms' | 'gradebook' | 'policies'

const TABS: { id: ClassroomTabId; labelKey: string; icon: typeof School }[] = [
  { id: 'classrooms', labelKey: 'school.tabs.classrooms', icon: School },
  { id: 'gradebook', labelKey: 'classrooms.tabs.gradebook', icon: BookCheck },
  { id: 'policies', labelKey: 'school.tabs.policies', icon: Settings },
]

const VALID_TABS = new Set<string>(TABS.map((t) => t.id))

// Signature glyph per tab (clean counterparts only); unmapped tabs stay static.
const TAB_SIGNATURE: Partial<Record<ClassroomTabId, IconName>> = {
  classrooms: 'overview',
  policies: 'settings',
}

// ============================================================================
// CLASSROOMS MODULE (main export)
// ============================================================================

export function ClassroomsModule() {
  const isPhone = useIsPhone()
  const schoolId = useActiveSchoolId() || undefined
  const canViewClassrooms = usePermission('view', 'scheduling', schoolId)
  const search = useSearch({ strict: false }) as { tab?: string }
  const tab = search.tab || 'classrooms'
  if (!canViewClassrooms) return <ScreenNoAccess screen="classes" />
  // The old Attendance tab: the overview, or its monthly report.
  if (tab === 'attendance') return <AttendanceTab />
  // Phones get the list as its own screen, without the tab strip.
  if (isPhone && tab === 'classrooms') return <PhoneClassrooms />
  return <ClassroomsPage />
}

function ClassroomsPage() {
  const navigate = useNavigate()
  const schedPerms = useResourcePermissions('scheduling')
  const canViewGrades = usePermission('view', 'grades')
  const schoolId = useActiveSchoolId() || ''
  // A lead has Exams among Academics' places; a teacher comes to them from their classes.
  const lead = useIsSchoolLead(schoolId)
  const canViewExams = usePermission('view', 'assessments', schoolId || undefined)
  const { t, formatNumber } = useAcademicsI18n()
  const { format } = useSchoolDate()
  const today = schoolToday(getSchoolContext().resolvedSettings?.timezone)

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
    count: tab.id === 'classrooms' && sectionCount ? sectionCount : undefined,
  }))
  const activeTabLabel = t(TABS.find((x) => x.id === activeTab)?.labelKey ?? 'school.tabs.classrooms')

  return (
    <div className="min-h-full bg-[rgb(var(--background-primary))]">
      <div className="border-b border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] px-4 pt-4 sm:px-6">
        <PageHero
          variant="page"
          title={t('classrooms.pageTitle')}
          // "10 classrooms · Sunday 21 Mangsir" (P-4 board): the count the tab shows, then the school's today.
          description={
            activeTab === 'classrooms' && sectionCount
              ? t('school.classrooms.headLine', { count: sectionCount, value: formatNumber(sectionCount), date: format(today, 'weekday') })
              : activeTab === 'classrooms' && sectionCount === 0
                ? format(today, 'weekday')
                : undefined
          }
          menu={
            <>
              {!lead && canViewExams && (
                <Button size="sm" variant="outline" className="shrink-0 max-lg:h-11" onClick={() => navigate({ to: '/exams' })}>
                  <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('classrooms.examsLink')}
                </Button>
              )}
              {/* With no classroom yet the empty state carries the first step itself. */}
              {schedPerms.create && !(activeTab === 'classrooms' && sectionCount === 0) && (
                <Button size="sm" className="shrink-0 max-lg:h-11" onClick={() => navigate({ to: '/classrooms/create' })}>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('school.classrooms.newClassroom')}
                </Button>
              )}
            </>
          }
        />
        <Tabs
          className="min-w-0"
          variant="line"
          value={activeTab}
          onChange={(v) => setActiveTab(v as ClassroomTabId)}
          tabs={tabItems}
          aria-label={t('classrooms.aria.tabs')}
        />
      </div>

      <div className="p-6 min-h-128" role="tabpanel" aria-label={activeTabLabel}>
        <div key={activeTab}>
            {activeTab === 'classrooms' && (
              <TabErrorBoundary tabName={t('school.tabs.classrooms')}>
                <ClassroomsTab />
              </TabErrorBoundary>
            )}

            {activeTab === 'gradebook' && !canViewGrades && <ListState state="denied" list={t('classrooms.tabs.gradebook')} />}

            {activeTab === 'gradebook' && canViewGrades && (
              <TabErrorBoundary tabName={t('classrooms.tabs.gradebook')}>
                <GradebookTab />
              </TabErrorBoundary>
            )}

            {activeTab === 'policies' && (
              <TabErrorBoundary tabName={t('school.tabs.policies')}>
                <PoliciesTab />
              </TabErrorBoundary>
            )}

        </div>
      </div>
    </div>
  )
}
