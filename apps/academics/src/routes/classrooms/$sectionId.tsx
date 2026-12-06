/**
 * Classroom Detail Page
 *
 * Google Classroom-inspired detail view for a single class section.
 * Tabs: Overview, Classwork, People, Progress (attendance and marks on one page)
 */

import { useState, useMemo, useCallback, useEffect } from 'react'
import { useParams, useNavigate, useSearch } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Users,
  MapPin,
  AlertCircle,
  LayoutDashboard,
  FileText,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react'
import { z } from 'zod'
import { useAcadFlag, useResourcePermissions } from '@edforge/abac'
import { Tabs, type TabItem, ConfirmSheet, useIsPhone, useIsPhonePortrait } from '@edforge/ui'
import { AnimatedIcon, type IconName } from '@edforge/ui/motion'
import { sectionKeys, useDeleteSection, useSection } from '../../hooks/useSections'
import { courseKeys, useCourse } from '../../hooks/useCourses'
import { useActiveSchoolId } from '../../stores/app.store'
import { getCapacityPercent } from '../../schemas/section.form'
import { getCoverForSubjectArea } from '../../lib/classroom-covers'
import { PeopleTab } from '../../components/classrooms/people/PeopleTab'
import { ClassroomActionsMenu } from '../../components/classrooms/ClassroomActionsMenu'
import { ClosedClassroomBanner } from '../../components/classrooms/ClosedClassroomBanner'
import { CloseClassroomPage } from '../../components/classrooms/people/CloseClassroomPage'
import { classroomSubtitle, classroomTitle, publishClassroomCrumb } from '../../lib/classroom-title'
import { sortGradeCodes } from '../../schemas/course.form'
import { gradeName } from '../../components/school/curriculum/labels'
import type { CourseResponseDto } from '@aibrains/shared-types'
import { TabErrorBoundary } from '../../components/common/TabErrorBoundary'
import { ProgressTab } from '../../components/classrooms/progress/ProgressTab'
import type { ClassroomSearch } from '../../lib/classroom-search'

// --- Overview ---
import { OverviewTab } from '../../components/classrooms/overview/OverviewTab'

// --- Classwork ---
import { ClassworkTab } from '../../components/classrooms/classwork/ClassworkTab'
import { useAcademicsI18n } from '../../lib/i18n'
import { PhoneClassroom, type PhoneClassroomTab } from '../../components/classrooms/classroom-page/PhoneClassroom'
import { PushedClassroomLoading } from '../../components/classrooms/classroom-page/PushedClassroom'
import { findCached } from '../../lib/classroom-glance'
import type { SectionWave1 } from '../../types/wave1'

// ============================================================================
// TYPES
// ============================================================================

type ClassroomDetailTab = 'overview' | 'classwork' | 'people' | 'progress'

const TABS: { id: ClassroomDetailTab; labelKey: string; icon: LucideIcon }[] = [
  { id: 'overview', labelKey: 'classrooms.tabs.overview', icon: LayoutDashboard },
  { id: 'classwork', labelKey: 'classrooms.tabs.classwork', icon: FileText },
  { id: 'people', labelKey: 'classrooms.tabs.people', icon: Users },
  { id: 'progress', labelKey: 'classrooms.tabs.progress', icon: TrendingUp },
]

const VALID_TABS = new Set<string>(TABS.map((t) => t.id))

// Bespoke signature where the metaphor is clean; the rest fall to generic motion.
const TAB_SIGNATURE: Partial<Record<ClassroomDetailTab, IconName>> = {
  overview: 'overview',
  people: 'people',
}

// ============================================================================
// LOADING SKELETON
// ============================================================================

function SectionSkeleton() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="flex items-center gap-4">
        <div className="h-12 w-12 rounded-xl bg-surface-secondary" />
        <div className="space-y-2">
          <div className="h-6 w-48 rounded bg-surface-secondary" />
          <div className="h-4 w-32 rounded bg-surface-secondary" />
        </div>
      </div>
      <div className="h-10 w-64 rounded bg-surface-secondary" />
      <div className="space-y-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-16 rounded-lg bg-surface-secondary" />
        ))}
      </div>
    </div>
  )
}

// ============================================================================
// SECTION DETAIL PAGE (main export)
// ============================================================================

export function ClassroomDetailPage() {
  const params = useParams({ strict: false }) as { sectionId?: string }
  const sectionId = params.sectionId || ''
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const { t, formatNumber } = useAcademicsI18n()
  const isPhone = useIsPhone()
  const portrait = useIsPhonePortrait()
  const queryClient = useQueryClient()

  // Tab state from URL; old Progress links are mapped in parseClassroomSearch
  const search = useSearch({ strict: false }) as ClassroomSearch
  const canClose = useAcadFlag('acadSectionClosedLock')
  const closing = canClose && search.mode === 'close'
  useEffect(() => {
    if (!canClose && search.mode === 'close') navigate({ search: { tab: search.tab ?? 'overview' } as never, replace: true })
  }, [canClose, search.mode, search.tab, navigate])
  const rawTab = search?.tab || 'overview'
  const activeTab: ClassroomDetailTab = VALID_TABS.has(rawTab) ? (rawTab as ClassroomDetailTab) : 'overview'

  // Old Progress links (?view=, ?tab=grades|attendance) are mapped by
  // parseClassroomSearch, but the router keeps the raw keys in the URL and
  // would map them again on every navigation. Drop them once.
  useEffect(() => {
    const raw = new URLSearchParams(window.location.search)
    const legacyTab = raw.get('tab') === 'grades' || raw.get('tab') === 'attendance'
    if (!raw.has('view') && !legacyTab) return
    navigate({
      search: ((prev: Record<string, unknown>) => {
        const next: Record<string, unknown> = { ...prev, tab: 'progress' }
        delete next.view
        return next
      }) as never,
      replace: true,
    })
  }, [navigate])

  const setActiveTab = useCallback(
    (tab: ClassroomDetailTab) => {
      navigate({ search: { tab } as any, replace: true })
    },
    [navigate]
  )

  // ABAC
  const schedPerms = useResourcePermissions('scheduling')
  const deleteMutation = useDeleteSection()
  const [confirmDelete, setConfirmDelete] = useState(false)

  // Validate sectionId
  const isValidId = useMemo(() => {
    try { z.string().uuid().parse(sectionId); return true } catch { return false }
  }, [sectionId])

  // Held upright, the classroom's own screen shows from the first frame (SH-5):
  // the row the class list already holds stands in until the classroom arrives.
  // A step or a section waits for the classroom itself.
  const ownScreen = portrait && !search.mode && activeTab === 'overview'
  const listed = useMemo(
    () => (ownScreen && sectionId ? findCached<SectionWave1>(queryClient.getQueriesData({ queryKey: sectionKeys.lists() }), (s) => s.sectionId === sectionId) : undefined),
    [ownScreen, queryClient, sectionId],
  )

  const { data: section, isLoading, error } = useSection({
    sectionId,
    schoolId,
    enabled: isValidId && !!schoolId,
    placeholderData: listed,
  })

  // Course fetch for subjectArea fallback (sections created before backfill)
  const { data: course } = useCourse({
    courseId: section?.courseId || '',
    schoolId,
    enabled: !!section && !section.subjectArea && !!schoolId,
  })

  // One title rule (L-16, S3-20): the breadcrumb names the classroom as the page does, and the
  // subtitle's grade comes only from a course already in hand (that read or the course list).
  const title = section ? classroomTitle(section) : ''
  useEffect(() => publishClassroomCrumb(sectionId, title), [sectionId, title])
  const listedCourse = useMemo(
    () => (section?.courseId ? findCached<CourseResponseDto>(queryClient.getQueriesData({ queryKey: courseKeys.lists() }), (c) => c.courseId === section.courseId) : undefined),
    [queryClient, section?.courseId],
  )
  const gradeCode = sortGradeCodes((course ?? listedCourse)?.gradeLevels ?? [])[0]
  const subtitle = section
    ? classroomSubtitle({ grade: gradeCode ? gradeName(gradeCode, t) : null, subject: section.courseName, teacher: section.primaryTeacherName }, t('classrooms.card.noTeacherAssigned'))
    : ''

  // Loading
  if (isLoading) {
    if (ownScreen) return <PushedClassroomLoading />
    return <div className="min-h-full p-6"><SectionSkeleton /></div>
  }

  // Not found
  if (!isValidId || error || !section) {
    return (
      <div className="min-h-full flex items-center justify-center p-6">
        <div className="text-center">
          <AlertCircle className="w-12 h-12 mx-auto text-text-tertiary mb-4" />
          <h2 className="text-lg font-semibold text-text-primary mb-2">{t('classrooms.empty.sectionNotFound')}</h2>
          <p className="text-sm text-text-secondary mb-4">
            {t('classrooms.empty.sectionNotFoundDescription')}
          </p>
          <button
            type="button"
            onClick={() => navigate({ to: '/classrooms', search: { tab: undefined } })}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[rgb(var(--action-primary-fg))] bg-[rgb(var(--action-primary-bg))] rounded-lg hover:bg-[rgb(var(--action-primary-bg-hover))] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('classrooms.actions.backToClassrooms')}
          </button>
        </div>
      </div>
    )
  }

  const percent = getCapacityPercent(section.currentEnrollment, section.maxEnrollment)
  const courseCover = getCoverForSubjectArea(section.subjectArea ?? course?.subjectArea)
  // Read-only here only while the flag is on; the server refuses writes once its own lock enforces.
  const closed = canClose && section.status === 'closed'
  // Closing and reopening need delete on scheduling. A close that stopped part-way is sent again to finish it.
  const offerClose = canClose && schedPerms.delete && (!closed || section.currentEnrollment > 0)
  const showClose = closing && offerClose

  const deleteSheet = (
    <ConfirmSheet
      open={confirmDelete}
      onCancel={() => setConfirmDelete(false)}
      onConfirm={async () => {
        await deleteMutation.mutateAsync({ sectionId, schoolId })
        setConfirmDelete(false)
        navigate({ to: '/classrooms', search: { tab: undefined } })
      }}
      title={t('classrooms.deleteDialog.title', { name: classroomTitle(section) })}
      body={t('classrooms.deleteDialog.body')}
      confirmLabel={t('classrooms.deleteDialog.confirm')}
      cancelLabel={t('classrooms.deleteDialog.cancel')}
      tone="danger"
      busy={deleteMutation.isPending}
    />
  )

  if (isPhone) {
    const actions = schedPerms.edit ? (
      <ClassroomActionsMenu
        onEdit={closed ? undefined : () => navigate({ to: `/classrooms/${sectionId}/edit` })}
        onRosterPdf={() => navigate({ search: { tab: 'people', mode: 'roster' } as never })}
        onClose={offerClose ? () => navigate({ search: { tab: activeTab, mode: 'close' } as never }) : undefined}
        onDelete={schedPerms.delete ? () => setConfirmDelete(true) : undefined}
        canDelete={section.currentEnrollment === 0}
      />
    ) : undefined
    const stepMode = showClose ? 'close' : search.mode && search.mode !== 'close' ? search.mode : undefined
    const pushed: PhoneClassroomTab | null = !stepMode && search.tab && activeTab !== 'overview' ? activeTab : null
    const content = showClose ? (
      <CloseClassroomPage
        section={section}
        schoolId={schoolId}
        onCancel={() => navigate({ search: { tab: activeTab } as never, replace: true })}
        onClosed={() => navigate({ search: { tab: activeTab } as never, replace: true })}
        onDelete={schedPerms.delete && section.currentEnrollment === 0 ? () => setConfirmDelete(true) : undefined}
      />
    ) : (
      <TabErrorBoundary tabName={t(`classrooms.tabs.${activeTab}`)}>
        {activeTab === 'people' && <PeopleTab section={section} closed={closed} />}
        {activeTab === 'progress' && <ProgressTab section={section} closed={closed} />}
        {activeTab === 'classwork' && <ClassworkTab section={section} />}
      </TabErrorBoundary>
    )
    return (
      <>
        <PhoneClassroom section={section} subtitle={subtitle} schoolId={schoolId} closed={closed} canReopen={schedPerms.delete} mode={stepMode} tab={pushed} content={content} trailing={actions} />
        {deleteSheet}
      </>
    )
  }

  return (
    <div className="min-h-full">
      {/* Cover Image Banner Header — compact full bleed */}
      <div className="relative">
        {/* Cover image */}
        <img
          src={courseCover.src}
          alt={courseCover.alt}
          className="absolute inset-0 w-full h-full object-cover"
        />
        {/* Enhanced gradient overlay for better text contrast */}
        <div className="absolute inset-0 bg-gradient-to-t from-[rgb(var(--background-overlay)/0.70)] via-[rgb(var(--background-overlay)/0.40)] to-[rgb(var(--background-overlay)/0.20)]" />

        {/* Content (positioned above overlay) */}
        <div className="relative px-4 sm:px-8 pt-5 pb-4">
          {/* Top bar: status + actions */}
          <div className="flex items-center justify-end mb-3">
            <div className="flex items-center gap-2">
              <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                section.isActive && !closed
                  ? 'bg-[rgb(var(--background-primary)/0.20)] text-[rgb(var(--action-primary-fg))]'
                  : 'bg-[rgb(var(--background-overlay)/0.20)] text-[rgb(var(--action-primary-fg))]/80'
              }`}>
                <div className={`w-1.5 h-1.5 rounded-full ${section.isActive && !closed ? 'bg-[rgb(var(--background-secondary))]' : 'bg-[rgb(var(--background-primary)/0.50)]'}`} />
                {closed ? t('classrooms.closed.status') : section.isActive ? t('status.active') : t('status.inactive')}
              </div>
              {schedPerms.edit && (
                <ClassroomActionsMenu
                  onEdit={closed ? undefined : () => navigate({ to: `/classrooms/${sectionId}/edit` })}
                  onRosterPdf={() => navigate({ search: { tab: 'people', mode: 'roster' } as never })}
                  onClose={offerClose ? () => navigate({ search: { tab: activeTab, mode: 'close' } as never }) : undefined}
                  onDelete={schedPerms.delete ? () => setConfirmDelete(true) : undefined}
                  canDelete={section.currentEnrollment === 0}
                />
              )}
            </div>
          </div>

          {/* Title + meta on banner — tighter layout */}
          <h1 className="text-2xl font-bold text-[rgb(var(--action-primary-fg))] drop-shadow-sm">
            {title}
          </h1>
          <p className="text-[rgb(var(--action-primary-fg))]/80 text-sm mt-0.5 drop-shadow-sm">{subtitle}</p>

          {/* Compact inline badges: enrollment + room */}
          <div className="mt-2 flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[rgb(var(--background-primary)/0.15)] text-[rgb(var(--action-primary-fg))]/90">
              <Users className="w-3 h-3" />
              {t('classrooms.detail.studentsWithCapacity', {
                current: formatNumber(section.currentEnrollment),
                max: formatNumber(section.maxEnrollment),
                percent: formatNumber(percent),
              })}
            </span>
            {(section.locationRoomNumber || section.roomNumber) && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[rgb(var(--background-primary)/0.15)] text-[rgb(var(--action-primary-fg))]/90">
                <MapPin className="w-3 h-3" />
                {section.locationRoomNumber || section.roomNumber}
              </span>
            )}
          </div>
        </div>
      </div>

      {closed && !showClose && (
        <div className="px-4 sm:px-8 pt-4">
          <ClosedClassroomBanner section={section} schoolId={schoolId} canReopen={schedPerms.delete} />
        </div>
      )}

      {/* Tabs — shared @edforge/ui primitive (house standard, accessible) */}
      {!showClose && (
        <div className="bg-surface-secondary/50">
          <div className="px-4 sm:px-8">
            <Tabs
              aria-label={t('classrooms.aria.classroomTabs')}
              value={activeTab}
              onChange={(value) => setActiveTab(value as ClassroomDetailTab)}
              className="overflow-x-auto"
              tabs={TABS.map((tab): TabItem => ({
                id: tab.id,
                label: (
                  <span className="flex items-center gap-2">
                    <AnimatedIcon name={TAB_SIGNATURE[tab.id]} icon={tab.icon} size={16} applyAccent={false} />
                    {t(tab.labelKey)}
                  </span>
                ),
              }))}
            />
          </div>
        </div>

      )}

      {showClose ? (
        <div className="px-4 sm:px-8 py-6">
          <CloseClassroomPage
            section={section}
            schoolId={schoolId}
            onCancel={() => navigate({ search: { tab: activeTab } as never, replace: true })}
            onClosed={() => navigate({ search: { tab: activeTab } as never, replace: true })}
            onDelete={schedPerms.delete && section.currentEnrollment === 0 ? () => setConfirmDelete(true) : undefined}
          />
        </div>
      ) : (
        <div className="px-4 sm:px-8 py-6 min-h-128" role="tabpanel">
          <div key={activeTab}>
              {activeTab === 'overview' && (
                <TabErrorBoundary tabName={t('classrooms.tabs.overview')}>
                  <OverviewTab section={section} />
                </TabErrorBoundary>
              )}

              {activeTab === 'classwork' && (
                <TabErrorBoundary tabName={t('classrooms.tabs.classwork')}>
                  <ClassworkTab section={section} />
                </TabErrorBoundary>
              )}

              {activeTab === 'people' && (
                <TabErrorBoundary tabName={t('classrooms.tabs.people')}>
                  <PeopleTab section={section} closed={closed} />
                </TabErrorBoundary>
              )}

              {activeTab === 'progress' && (
                <TabErrorBoundary tabName={t('classrooms.tabs.progress')}>
                  <ProgressTab section={section} closed={closed} />
                </TabErrorBoundary>
              )}
          </div>
        </div>
      )}

      {deleteSheet}
    </div>
  )
}
