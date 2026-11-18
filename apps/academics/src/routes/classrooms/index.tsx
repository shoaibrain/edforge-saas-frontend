/**
 * Classrooms module (/classrooms): the school-wide classroom tabs.
 *
 * - Classrooms: every classroom of a year as cards or a grouped list, under
 *   one hero band (components/school/classrooms).
 * - Gradebook: grade analytics and cross-classroom grade recording.
 * - Grading policies: policy management.
 * - Attendance: daily attendance and analytics.
 *
 * The `?tab=` URL is the source of truth; old `?tab=overview` links land on
 * Classrooms.
 */

import { useState, useMemo, useEffect, useCallback } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { motion, AnimatePresence } from 'framer-motion'
import { useResourcePermissions } from '@edforge/abac'
import {
  School,
  BarChart3,
  BookCheck,
  Settings,
  ClipboardCheck,
  Plus,
  GraduationCap,
  Lock,
  AlertTriangle,
  ChevronLeft,
} from 'lucide-react'
import { Button, Select, Tabs } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { useSections, flattenSectionPages, getSectionTotalFromPages, useSectionRoster } from '../../hooks/useSections'
import { useGradesStore } from '../../stores/grades.store'
import { useCurrentAcademicYear, useGradingPeriods } from '../../hooks'
import { useSectionGrades, useGradingPolicies } from '../../hooks/useGrades'
import { GradebookGrid } from '../../components/grades/GradebookGrid'
import { GradebookLaunchpad } from '../../components/grades/GradebookLaunchpad'
import { GradingPolicyList } from '../../components/grades/GradingPolicyList'
import { BulkGradeModal } from '../../components/grades/BulkGradeModal'
import { FinalizationWizard } from '../../components/grades/FinalizationWizard'
import { AssignmentEditor } from '../../components/grades/AssignmentEditor'
import { GradeOverview } from '../grades/overview'
import { ClassroomsTab } from '../../components/school/classrooms/ClassroomsTab'
import { TabErrorBoundary } from '../../components/common/TabErrorBoundary'
import { NoCurrentAcademicYearEmptyState } from '../../components/common'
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
// GRADEBOOK TAB (Grade Analytics + Grade Recording)
// ============================================================================

function GradebookTab() {
  const schoolId = useActiveSchoolId() || ''
  const navigate = useNavigate()
  const { t } = useAcademicsI18n()
  const gradePerms = useResourcePermissions('grades')
  // Gradebook views: launchpad (no section entered) → section grid → analytics
  // (school-wide, opens in place of the grid). `gbEntered` gates launchpad↔grid;
  // `showAnalytics` swaps in the analytics view over either.
  const [gbEntered, setGbEntered] = useState(false)
  const [showAnalytics, setShowAnalytics] = useState(false)
  const [lastSectionId, setLastSectionId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('edf-cr-lastsec')
    } catch {
      return null
    }
  })

  // --- Grade Analytics data ---
  const { data: currentYear } = useCurrentAcademicYear(schoolId)
  const { data: policies } = useGradingPolicies(schoolId)
  const defaultPolicy = useMemo(() => policies?.find((p) => p.isDefault), [policies])

  // --- Gradebook data ---
  const selectedSectionId = useGradesStore((s) => s.selectedSectionId)
  const setSelectedSectionId = useGradesStore((s) => s.setSelectedSectionId)
  const selectedTermId = useGradesStore((s) => s.selectedTermId)
  const setSelectedTermId = useGradesStore((s) => s.setSelectedTermId)

  const [showBulkModal, setShowBulkModal] = useState(false)
  const [showFinalize, setShowFinalize] = useState(false)
  const [showAssignmentEditor, setShowAssignmentEditor] = useState(false)

  const { data: gradingPeriods } = useGradingPeriods(schoolId, currentYear?.yearId || '', !!currentYear?.yearId)
  const hasGradingPeriods = !!gradingPeriods && gradingPeriods.length > 0

  useEffect(() => {
    if (!hasGradingPeriods && currentYear?.yearId && !selectedTermId) {
      setSelectedTermId(currentYear.yearId)
    }
  }, [hasGradingPeriods, currentYear?.yearId, selectedTermId, setSelectedTermId])

  const effectiveTermId = selectedTermId || (hasGradingPeriods ? null : currentYear?.yearId) || null

  const { data: sectionsData, isLoading: sectionsLoading } = useSections({
    schoolId,
    filters: { isActive: true, academicYearId: currentYear?.yearId },
    enabled: !!schoolId,
  })
  const sections = useMemo(() => flattenSectionPages(sectionsData), [sectionsData])

  // Enter a section's gradebook grid (from the launchpad or the switcher);
  // persists the id so Attendance stays in sync + the launchpad can resume it.
  const enterSection = useCallback(
    (id: string) => {
      setSelectedSectionId(id)
      setLastSectionId(id)
      setShowAnalytics(false)
      setGbEntered(true)
      try {
        localStorage.setItem('edf-cr-lastsec', id)
      } catch {
        /* ignore */
      }
    },
    [setSelectedSectionId],
  )

  // Back to the launchpad — keep the section selected so Attendance keeps it.
  const backToLaunchpad = useCallback(() => {
    setGbEntered(false)
    setShowAnalytics(false)
  }, [])

  const { data: gradebook, isLoading: gradesLoading } = useSectionGrades(
    selectedSectionId || '',
    { schoolId, termId: effectiveTermId || undefined },
    !!selectedSectionId && !!schoolId
  )

  const { data: roster } = useSectionRoster({
    sectionId: selectedSectionId || '',
    schoolId,
    enabled: !!selectedSectionId && !!schoolId,
  })

  const policyCategories = useMemo(
    () => defaultPolicy?.categoryWeights?.map((c) => ({ id: c.categoryId, label: c.categoryName })) ?? [],
    [defaultPolicy]
  )
  const hasNoPolicies = policies !== undefined && policies.length === 0
  const hasNoDefaultPolicy = policies !== undefined && policies.length > 0 && !defaultPolicy

  const selectedSection = sections.find((s) => s.sectionId === selectedSectionId)
  const hasAllFinalized = useMemo(() => {
    const grades = gradebook?.grades ?? []
    return grades.length > 0 && grades.every((g) => g.isFinal)
  }, [gradebook])

  // "% graded · avg" chip for the section-context sub-header.
  const gradedStats = useMemo(() => {
    const grades = gradebook?.grades ?? []
    const rosterCount = roster?.students?.length ?? 0
    if (grades.length === 0 || rosterCount === 0) return null
    return {
      pct: Math.round((grades.length / rosterCount) * 100),
      avg: Math.round(grades.reduce((sum, g) => sum + g.numericGrade, 0) / grades.length),
    }
  }, [gradebook, roster])

  const handleViewReportCard = useCallback(
    (studentId: string, studentName: string) => {
      navigate({ to: '/classrooms/report-card', search: { studentId, studentName } })
    },
    [navigate]
  )

  if (!currentYear?.yearId) {
    return <NoCurrentAcademicYearEmptyState />
  }

  // Grade Analytics — school-wide; opens in place of the grid/launchpad.
  if (showAnalytics) {
    return (
      <GradeOverview
        schoolId={schoolId}
        academicYearId={currentYear.yearId}
        policyWeights={defaultPolicy?.categoryWeights}
        onBack={() => setShowAnalytics(false)}
      />
    )
  }

  // Launchpad — the default landing when no section is open.
  if (!gbEntered || !selectedSectionId) {
    if (!sectionsLoading && sections.length === 0) {
      return (
        <div className="bg-surface-secondary rounded-xl border border-border-secondary p-12 text-center">
          <GraduationCap className="w-12 h-12 mx-auto text-text-tertiary mb-4" />
          <h4 className="text-lg font-medium text-text-primary mb-2">
            {t('classrooms.gradebook.launchpad.noSectionsTitle')}
          </h4>
          <p className="text-text-secondary max-w-md mx-auto">{t('classrooms.empty.noSectionsAssigned')}</p>
        </div>
      )
    }
    return (
      <GradebookLaunchpad
        sections={sections}
        schoolId={schoolId}
        termId={effectiveTermId || undefined}
        lastSectionId={lastSectionId}
        onEnterSection={enterSection}
        onOpenAnalytics={() => setShowAnalytics(true)}
      />
    )
  }

  // Section grid view — section-context sub-header + grid + modals.
  return (
    <div className="space-y-5">
      {/* Section-context sub-header */}
      <div className="flex items-center gap-3 flex-wrap">
        <button
          type="button"
          onClick={backToLaunchpad}
          className="inline-flex items-center gap-1 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          {t('classrooms.gradebook.launchpad.backToSections')}
        </button>
        <div className="w-px h-6 bg-border-primary/30" />
        <Select
          className="min-w-64"
          value={selectedSectionId ?? ''}
          onChange={(v) => v && enterSection(v)}
          placeholder={t('classrooms.gradebook.selectSection')}
          options={sections.map((s) => ({
            value: s.sectionId,
            label: `${s.courseName || s.courseCode || t('classrooms.gradebook.sectionFallback')} - ${s.sectionNumber}`,
          }))}
        />

        {gradingPeriods && gradingPeriods.length > 0 && (
          <Select
            className="min-w-48"
            value={selectedTermId ?? ''}
            onChange={(v) => setSelectedTermId(v || null)}
            placeholder={t('classrooms.gradebook.selectGradingPeriod')}
            options={gradingPeriods.map((gp) => ({
              value: gp.termId ?? gp.periodId ?? '',
              label: gp.name,
            }))}
          />
        )}

        {gradedStats && (
          <span className="inline-flex h-7 items-center rounded-full bg-[rgb(var(--state-warning-bg)/0.4)] px-2.5 text-xs font-medium text-[rgb(var(--state-warning-fg))]">
            {t('classrooms.gradebook.gradedChip', { pct: gradedStats.pct, avg: gradedStats.avg })}
          </span>
        )}

        <div className="ml-auto flex items-center gap-2">
          {hasGradingPeriods && !selectedTermId && (
            <span className="text-xs text-caramel-300">{t('classrooms.gradebook.selectGradingPeriodPrompt')}</span>
          )}
          {gradePerms.create && (
            <Button size="sm" onClick={() => setShowBulkModal(true)} disabled={!effectiveTermId || !currentYear?.yearId}>
              <Plus className="w-3.5 h-3.5" />
              {t('classrooms.actions.record')}
            </Button>
          )}
          {gradePerms.edit && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowFinalize(true)}
              disabled={!effectiveTermId || !currentYear?.yearId}
            >
              <Lock className="w-3.5 h-3.5" />
              {t('classrooms.actions.finalize')}
            </Button>
          )}
          <button
            type="button"
            onClick={() => setShowAnalytics(true)}
            className="inline-flex items-center gap-2 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
          >
            <BarChart3 className="w-4 h-4" />
            {t('classrooms.actions.gradeAnalytics')}
          </button>
        </div>
      </div>

      {/* Warnings */}
      {hasNoPolicies && selectedSectionId && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-caramel-50/40 dark:bg-caramel-500/8 border border-caramel-300/25 dark:border-caramel-400/15">
          <AlertTriangle className="w-6 h-6 text-golden-400 flex-shrink-0" />
          <div>
            <p className="text-sm text-text-primary font-medium">{t('classrooms.gradebook.noPolicyTitle')}</p>
            <p className="text-xs text-text-secondary mt-0.5">
              {t('classrooms.gradebook.noPolicyDescription')}
            </p>
          </div>
        </div>
      )}
      {hasNoDefaultPolicy && selectedSectionId && (
        <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-[rgb(var(--state-info-bg)/0.18)]/30 dark:bg-[rgb(var(--state-info-fg))]/8 border border-[rgb(var(--state-info-border)/0.30)] ">
          <AlertTriangle className="w-5 h-5 text-[rgb(var(--state-info-fg))] flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm text-text-primary font-medium">{t('classrooms.gradebook.noDefaultPolicyTitle')}</p>
            <p className="text-xs text-text-secondary mt-0.5">
              {t('classrooms.gradebook.noDefaultPolicyDescription', { count: policies?.length ?? 0 })}
            </p>
          </div>
        </div>
      )}

      {/* Gradebook grid (roster always renders — empty-section state lives in GradebookGrid) */}
      <GradebookGrid
        grades={gradebook?.grades ?? []}
        roster={roster?.students ?? []}
        isLoading={gradesLoading}
        sectionId={selectedSectionId}
        courseId={selectedSection?.courseId}
        courseName={selectedSection?.courseName}
        schoolId={schoolId}
        termId={effectiveTermId || ''}
        academicYearId={currentYear?.yearId}
        teacherId={selectedSection?.primaryTeacherId}
        disabled={hasAllFinalized || !effectiveTermId || !gradePerms.edit}
        onAddAssignment={gradePerms.create && effectiveTermId ? () => setShowAssignmentEditor(true) : undefined}
        onViewReportCard={handleViewReportCard}
      />

      {/* Modals */}
      {showBulkModal && selectedSectionId && selectedSection && selectedSection.courseId && effectiveTermId && currentYear?.yearId && (
        <BulkGradeModal
          open={showBulkModal}
          onClose={() => setShowBulkModal(false)}
          students={roster?.students ?? []}
          sectionId={selectedSectionId}
          courseId={selectedSection.courseId}
          courseName={selectedSection.courseName}
          schoolId={schoolId}
          termId={effectiveTermId}
          academicYearId={currentYear.yearId}
          teacherId={selectedSection.primaryTeacherId}
          categories={policyCategories}
        />
      )}
      {showAssignmentEditor && selectedSectionId && selectedSection && selectedSection.courseId && effectiveTermId && currentYear?.yearId && (
        <AssignmentEditor
          onClose={() => setShowAssignmentEditor(false)}
          sectionId={selectedSectionId}
          courseId={selectedSection.courseId}
          schoolId={schoolId}
          termId={effectiveTermId}
          academicYearId={currentYear.yearId}
          teacherId={selectedSection.primaryTeacherId}
          students={roster?.students ?? []}
          categories={policyCategories}
        />
      )}
      {showFinalize && selectedSectionId && effectiveTermId && (
        <FinalizationWizard
          open={showFinalize}
          onClose={() => setShowFinalize(false)}
          sectionId={selectedSectionId}
          schoolId={schoolId}
          termId={effectiveTermId}
        />
      )}
    </div>
  )
}

// ============================================================================
// ATTENDANCE BOARD TAB — direct import (React.lazy conflicts with Module Federation)
// ============================================================================

import { AttendanceModule } from '../attendance/index'

// ============================================================================
// CLASSROOMS MODULE (main export)
// ============================================================================

export function ClassroomsModule() {
  const navigate = useNavigate()
  const schedPerms = useResourcePermissions('scheduling')
  const schoolId = useActiveSchoolId() || ''
  const { t } = useAcademicsI18n()

  const { data: currentYear } = useCurrentAcademicYear(schoolId)
  const { data: sectionPages } = useSections({
    schoolId,
    filters: { academicYearId: currentYear?.yearId, isActive: true },
    enabled: !!schoolId && !!currentYear?.yearId,
    limit: 1,
  })
  const sectionCount = getSectionTotalFromPages(sectionPages)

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
                <GradingPolicyList />
              </TabErrorBoundary>
            )}

            {activeTab === 'attendance' && (
              <TabErrorBoundary tabName={t('classrooms.tabs.attendanceBoard')}>
                <AttendanceModule />
              </TabErrorBoundary>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

export default ClassroomsModule
