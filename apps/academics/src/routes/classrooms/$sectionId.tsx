/**
 * Classroom Detail Page
 *
 * One classroom: the page head (grade · class teacher over the classroom's
 * name, Take attendance, Enter marks), then the tabs: Overview (the band,
 * P-5 `classroom`, S11-01), Classwork, People, Progress (attendance and marks).
 */

import { namedGrade } from '../../lib/grade-sections'
import { lazy, Suspense, useState, useMemo, useCallback, useEffect } from 'react'
import { useParams, useNavigate, useSearch } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Users,
  AlertCircle,
  Check,
  LayoutDashboard,
  FileText,
  TrendingUp,
  AlertTriangle,
  type LucideIcon,
  Archive,
  FileDown,
  Pencil,
  Trash2,
} from 'lucide-react'
import { z } from 'zod'
import { readApiError } from '@edforge/api-client/errors'
import { useAcadFlag, usePermission, useResourcePermissions } from '@edforge/abac'
import { useFeature } from '@edforge/api-client/features'
import { formatSchoolTime } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Button, InlineAlert, cn, MobilePageFrame, PageHero, Skeleton, Tabs, type TabItem, ConfirmSheet, useIsPhone, ErrorState, NoAccess, OfflineBanner, useOnlineStatus } from '@edforge/ui'
import { AnimatedIcon, type IconName } from '@edforge/ui/motion'
import { sectionKeys, useDeleteSection, useSection, useSectionRoster } from '../../hooks/useSections'
import { ENDED_EMPLOYMENT, flattenStaffData, useSchoolStaff } from '../../hooks/useStaff'
import { courseKeys, useCourse } from '../../hooks/useCourses'
import { useActiveSchoolId } from '../../stores/app.store'
import { useClassroomStaffWrite } from '../../hooks/useClassroomStaffWrite'
import { ClassroomActionsMenu } from '../../components/classrooms/ClassroomActionsMenu'
import { ClosedClassroomBanner } from '../../components/classrooms/ClosedClassroomBanner'
import { CloseClassroomPage } from '../../components/classrooms/people/CloseClassroomPage'
import { useClassEntry } from '../../lib/class-entry'
import { classroomSubtitle, classroomTitle, publishClassroomCrumb, publishTrail } from '../../lib/classroom-title'
import { sortGradeCodes } from '../../schemas/course.form'
import { gradeName } from '../../components/school/curriculum/labels'
import type { CourseResponseDto } from '@aibrains/shared-types'
import { TabErrorBoundary } from '../../components/common/TabErrorBoundary'
import { ScreenNoAccess } from '../../components/common/ScreenNoAccess'
import type { ClassroomSearch } from '../../lib/classroom-search'

// --- Stream ---
import { ClassroomStreamView } from '../../components/classrooms/stream/ClassroomStreamView'
import { NewPost } from '../../components/classrooms/stream/NewPost'
import { ClassPageHead } from '../../components/classrooms/stream/ClassPageHead'
import { ClassSchedule } from '../../components/classrooms/stream/ClassSchedule'
import { ClassUnreadable } from '../../components/classrooms/stream/ClassUnreadable'

// --- Overview ---
import { OverviewTab } from '../../components/classrooms/overview/OverviewTab'

// --- Classwork ---
import { ProgressTab } from '../../components/classrooms/progress/ProgressTab'
import { ProgressView } from '../../components/classrooms/progress/ProgressView'
import { useAcademicsI18n } from '../../lib/i18n'
import { PhoneClassroom, type PhoneClassroomTab } from '../../components/classrooms/classroom-page/PhoneClassroom'
import { PushedClassroomLoading } from '../../components/classrooms/classroom-page/PushedClassroom'
import { EnterMarksAction } from '../../components/classrooms/classroom-page/EnterMarksAction'
import { findCached } from '../../lib/classroom-glance'
import type { SectionWave1 } from '../../types/wave1'

// ============================================================================
// TYPES
// ============================================================================

type ClassroomDetailTab = 'overview' | 'classwork' | 'people' | 'progress'

/** Classwork and People arrive when first opened; Progress is where the roll is taken, so it comes with the page. */
const TAB_CODE = {
  classwork: () => import('../../components/classrooms/classwork/ClassworkTab'),
  people: () => import('../../components/classrooms/people/PeopleTab'),
}
const ClassworkTab = lazy(() => TAB_CODE.classwork().then((m) => ({ default: m.ClassworkTab })))
const PeopleTab = lazy(() => TAB_CODE.people().then((m) => ({ default: m.PeopleTab })))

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
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-6 w-48 rounded-md" />
        <Skeleton className="h-4 w-32 rounded-md" />
      </div>
      <Skeleton className="h-10 w-64 rounded-md" />
      <div className="space-y-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-16 rounded-lg" />
        ))}
      </div>
    </div>
  )
}

// ============================================================================
// SECTION DETAIL PAGE (main export)
// ============================================================================

const TabLoading = () => (
  <div className="space-y-3" aria-busy="true">
    <Skeleton className="h-11 w-full" />
    <Skeleton className="h-11 w-full" />
    <Skeleton className="h-11 w-full" />
  </div>
)

export function ClassroomDetailPage() {
  const canView = usePermission('view', 'scheduling', useActiveSchoolId() || undefined)
  if (!canView) return <ScreenNoAccess screen="classes" />
  return <ClassroomDetail />
}

function ClassroomDetail() {
  const params = useParams({ strict: false }) as { sectionId?: string }
  const sectionId = params.sectionId || ''
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const { t, i18n } = useAcademicsI18n()
  const { t: tPortal } = useTranslation('portal')
  const isPhone = useIsPhone()
  const queryClient = useQueryClient()

  // Tab state from URL; old Progress links are mapped in parseClassroomSearch
  const search = useSearch({ strict: false }) as ClassroomSearch
  const canClose = useAcadFlag('acadSectionClosedLock')
  // With the stream on, it is what the classroom opens on; the other tabs stay.
  const streamOn = useFeature('acadClassroomStream')
  const online = useOnlineStatus()
  const closing = canClose && search.mode === 'close'
  useEffect(() => {
    if (!canClose && search.mode === 'close') navigate({ search: { tab: search.tab ?? 'overview' } as never, replace: true })
  }, [canClose, search.mode, search.tab, navigate])
  const rawTab = search?.tab || 'overview'
  // Progress is the register over the term: a reader the server refuses it has the stream alone.
  const canSeeProgress = usePermission('view', 'attendance', schoolId)
  const asked: ClassroomDetailTab = VALID_TABS.has(rawTab) ? (rawTab as ClassroomDetailTab) : 'overview'
  const activeTab: ClassroomDetailTab = asked === 'progress' && streamOn && !canSeeProgress ? 'overview' : asked
  useClassEntry(sectionId, activeTab === 'overview' && !search.mode)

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
      const open = () => navigate({ search: { tab } as any, replace: true })
      // Fetch first, so the tab before stays on screen instead of a flash of loading.
      if (tab === 'classwork' || tab === 'people') void TAB_CODE[tab]().then(open, open)
      else open()
    },
    [navigate]
  )

  // ABAC
  const schedPerms = useResourcePermissions('scheduling')
  const gradePerms = useResourcePermissions('grades')
  const canTakeAttendance = usePermission('create', 'attendance')
  const isOnStaff = useClassroomStaffWrite()
  const deleteMutation = useDeleteSection()
  const [confirmDelete, setConfirmDelete] = useState(false)

  // Validate sectionId
  const isValidId = useMemo(() => {
    try { z.string().uuid().parse(sectionId); return true } catch { return false }
  }, [sectionId])

  // On a phone, the classroom's own screen shows from the first frame (SH-5):
  // the row the class list already holds stands in until the classroom arrives.
  // A step or a section waits for the classroom itself.
  const ownScreen = isPhone && !search.mode && activeTab === 'overview'
  const listed = useMemo(
    () => (ownScreen && sectionId ? findCached<SectionWave1>(queryClient.getQueriesData({ queryKey: sectionKeys.lists() }), (s) => s.sectionId === sectionId) : undefined),
    [ownScreen, queryClient, sectionId],
  )

  const { data: section, dataUpdatedAt, isLoading, error, fetchStatus, refetch } = useSection({
    sectionId,
    schoolId,
    enabled: isValidId && !!schoolId,
    placeholderData: listed,
  })

  // The classroom itself answers any reader of the school; its students only its own teachers (403).
  const roster = useSectionRoster({ sectionId, schoolId, enabled: !!section && !!schoolId })

  // Course fetch for subjectArea fallback (sections created before backfill)
  const { data: course } = useCourse({
    courseId: section?.courseId || '',
    schoolId,
    enabled: !!section && !section.subjectArea && !!schoolId,
  })
  const staffQuery = useSchoolStaff(schoolId, !!section?.primaryTeacherId)
  const teacherLeft = useMemo(() => {
    if (!section?.primaryTeacherId) return false
    const match = flattenStaffData(staffQuery.data).find((s) => s.staffId === section.primaryTeacherId)
    return Boolean(match?.employmentStatus && ENDED_EMPLOYMENT.has(match.employmentStatus))
  }, [section?.primaryTeacherId, staffQuery.data])

  // One title rule (L-16, S3-20): the breadcrumb names the classroom as the page does, and the
  // subtitle's grade comes only from a course already in hand (that read or the course list).
  const title = section ? classroomTitle(section) : ''
  useEffect(() => publishClassroomCrumb(sectionId, title), [sectionId, title])
  // A refused page draws no trail; the shell hides one of a single step.
  const noTrail = streamOn && readApiError(roster.error).status === 403
  useEffect(() => (noTrail ? publishTrail(`/classrooms/${sectionId}`, [{ label: title }]) : undefined), [noTrail, sectionId, title])
  const listedCourse = useMemo(
    () => (section?.courseId ? findCached<CourseResponseDto>(queryClient.getQueriesData({ queryKey: courseKeys.lists() }), (c) => c.courseId === section.courseId) : undefined),
    [queryClient, section?.courseId],
  )
  // A course over several grades: the grade the identifier names ("10A" under 9–10 is Grade 10, #1051).
  const gradeCode = section ? namedGrade(section.sectionNumber ?? '', sortGradeCodes((course ?? listedCourse)?.gradeLevels ?? []), section.courseName ?? '') || undefined : undefined
  const subtitle = section
    ? classroomSubtitle({ grade: gradeCode ? gradeName(gradeCode, t) : null, subject: section.courseName, teacher: section.primaryTeacherName }, t('classrooms.card.noTeacherAssigned'))
    : ''

  // Loading
  if (isLoading) {
    if (ownScreen) return <PushedClassroomLoading />
    return <div className="min-h-full p-6"><SectionSkeleton /></div>
  }

  // A failed or offline read says so; only the server's own answer says there is no such classroom.
  const gone = !isValidId || [403, 404].includes(readApiError(error).status ?? 0)
  if (!gone && !section && (error || fetchStatus === 'paused')) {
    if (streamOn) return <ClassUnreadable sectionId={sectionId} offline={fetchStatus === 'paused'} onRetry={() => void refetch()} />
    return (
      <div className="min-h-full flex items-center justify-center p-6">
        <ErrorState onRetry={() => void refetch()} />
      </div>
    )
  }

  // Not found
  if (gone || !section) {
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
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[rgb(var(--on-tint))] bg-[rgb(var(--tint))] rounded-lg hover:bg-[rgb(var(--tint-hover))] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {t('classrooms.actions.backToClassrooms')}
          </button>
        </div>
      </div>
    )
  }

  // Refused the students: say so, not a class of none with actions the server would refuse.
  if (readApiError(roster.error).status === 403) {
    // With the stream on, the class keeps its head: its name and who takes it are not what was refused.
    if (streamOn) {
      const refused = (
        <>
          <ClassPageHead section={section} schoolId={schoolId} closed markable={false} refused onPost={() => {}} />
          <NoAccess title={tPortal('classroom.notYours')} who={tPortal('classroom.notYoursStaffHint')} />
        </>
      )
      if (!isPhone) return <div className="flex min-h-full flex-col gap-4 p-4 lg:p-5 lg:px-8">{refused}</div>
      return (
        <MobilePageFrame chrome="root" title={title} className="bg-transparent">
          <div className="flex flex-col gap-4">{refused}</div>
        </MobilePageFrame>
      )
    }
    return <NoAccess page={title} title={t('classrooms.empty.noAccess')} who={t('takeAttendance.denyWho', { name: title })} />
  }

  // Read-only here only while the flag is on; the server refuses writes once its own lock enforces.
  const closed = canClose && section.status === 'closed'
  // Closing and reopening need delete on scheduling. A close that stopped part-way is sent again to finish it.
  const onStaff = isOnStaff({ teacherId: section.primaryTeacherId, coTeacherIds: section.coTeacherIds ?? [] })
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

  if (streamOn && search.mode === 'post' && !closed) return <NewPost section={section} schoolId={schoolId} />

  if (isPhone && !(streamOn && activeTab === 'overview' && !search.mode)) {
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
        <Suspense fallback={<TabLoading />}>
          {activeTab === 'people' && <PeopleTab section={section} closed={closed} />}
          {activeTab === 'progress' && (streamOn ? <ProgressView section={section} schoolId={schoolId} closed={closed} /> : <ProgressTab section={section} closed={closed} />)}
          {activeTab === 'classwork' && <ClassworkTab section={section} />}
        </Suspense>
      </TabErrorBoundary>
    )
    return (
      <>
        <PhoneClassroom section={section} schoolId={schoolId} closed={closed} canReopen={schedPerms.delete} mode={stepMode} tab={pushed} content={content} trailing={actions} />
        {deleteSheet}
      </>
    )
  }

  // The page head (P-5 `classroom`, S11-01): the system's head in place of the dark cover hero.
  // Grade · class teacher above the classroom's name (L-16); Take attendance and Enter marks beside it.
  const markable = !closed && (gradePerms.create || onStaff)
  const actions = schedPerms.edit ? (
    <ClassroomActionsMenu
      onEdit={closed ? undefined : () => navigate({ to: `/classrooms/${sectionId}/edit` })}
      onRosterPdf={() => navigate({ search: { tab: 'people', mode: 'roster' } as never })}
      onClose={offerClose ? () => navigate({ search: { tab: activeTab, mode: 'close' } as never }) : undefined}
      onDelete={schedPerms.delete ? () => setConfirmDelete(true) : undefined}
      canDelete={section.currentEnrollment === 0}
    />
  ) : undefined
  const moreItems = !schedPerms.edit
    ? []
    : [
        !closed && { label: t('classrooms.actions.editSection'), icon: Pencil, onPress: () => void navigate({ to: `/classrooms/${sectionId}/edit` }) },
        { label: t('classrooms.actions.printRoster'), icon: FileDown, onPress: () => void navigate({ search: { tab: 'people', mode: 'roster' } as never }) },
        offerClose && { label: t('classrooms.actions.closeClassroom'), icon: Archive, destructive: true, onPress: () => void navigate({ search: { tab: activeTab, mode: 'close' } as never }) },
        schedPerms.delete && section.currentEnrollment === 0 && { label: t('classrooms.actions.deleteClassroom'), icon: Trash2, destructive: true, onPress: () => setConfirmDelete(true) },
      ].flatMap((item) => (item ? [item] : []))
  // Taking the roll is a task screen of its own (P-5 roll call): no classroom head, no tabs.
  if (search.mode === 'attendance' && !showClose) {
    return (
      <div className="flex min-h-full flex-col p-4 lg:p-5">
        <TabErrorBoundary tabName={t('classrooms.tabs.progress')}>
          <ProgressTab section={section} closed={closed} />
        </TabErrorBoundary>
        {deleteSheet}
      </div>
    )
  }
  const page = (
    <>
      {streamOn ? (
        <ClassPageHead
          section={section}
          schoolId={schoolId}
          closed={closed}
          markable={markable}
          state={closed ? t('classrooms.closed.status') : section.isActive ? undefined : t('status.inactive')}
          more={moreItems}
          onTakeAttendance={canTakeAttendance && !closed ? () => navigate({ search: { tab: 'progress', mode: 'attendance' } as never }) : undefined}
          onPost={() => navigate({ search: { mode: 'post' } as never })}
        />
      ) : (
        <PageHero
          variant="page"
          eyebrow={subtitle}
          title={title}
          description={closed ? t('classrooms.closed.status') : section.isActive ? undefined : t('status.inactive')}
          primary={
            canTakeAttendance && !closed
              ? { label: t('classrooms.pushed.takeAttendance'), icon: <Check className="h-4 w-4" />, onClick: () => navigate({ search: { tab: 'progress', mode: 'attendance' } as never }) }
              : undefined
          }
          secondary={
            markable ? (
              <EnterMarksAction section={section} schoolId={schoolId} />
            ) : undefined
          }
          menu={actions}
          className="pb-0 md:pb-0"
        />
      )}

      {streamOn && !online && (
        <div data-page-offline="">
          <OfflineBanner className="mb-0 [&_svg]:size-4.5" message={t('portal:classroom.offline', { time: formatSchoolTime(new Date(dataUpdatedAt).toISOString(), { language: i18n.language }) })} />
        </div>
      )}
      {closed && !showClose && <ClosedClassroomBanner section={section} schoolId={schoolId} canReopen={schedPerms.delete} />}
      {teacherLeft && !showClose && (
        <InlineAlert variant="warning" icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />} title={t('school.classrooms.teacherLeft')}>
          <span className="block">{t('school.classrooms.teacherLeftBanner', { name: section.primaryTeacherName || t('classrooms.card.noTeacherAssigned') })}</span>
          {schedPerms.edit && !closed && (
            <Button variant="outline" size="sm" className="mt-2" onClick={() => navigate({ to: `/classrooms/${sectionId}/edit` })}>
              {t('school.classrooms.assignTeacher')}
            </Button>
          )}
        </InlineAlert>
      )}

      {streamOn && !showClose && (activeTab === 'overview' || activeTab === 'progress') && <ClassSchedule section={section} schoolId={schoolId} />}

      {/* With the stream on there are two views; the class list and classwork open from beside the stream. */}
      {streamOn && canSeeProgress && !showClose && (activeTab === 'overview' || activeTab === 'progress') && (
        <Tabs
          variant="segmented"
          aria-label={t('portal:classroom.view')}
          className="self-start"
          value={activeTab}
          onChange={(value) => setActiveTab(value as ClassroomDetailTab)}
          tabs={[
            { id: 'overview', label: t('portal:classroom.stream') },
            { id: 'progress', label: t('classrooms.tabs.progress') },
          ]}
        />
      )}
      {streamOn && !showClose && (activeTab === 'classwork' || activeTab === 'people') && (
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setActiveTab('overview')}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t('portal:classroom.stream')}
          </Button>
          <span className="flex-1" />
          {activeTab === 'people' && (
            <Button variant="ghost" size="sm" onClick={() => setActiveTab('classwork')}>
              {t('classrooms.tabs.classwork')}
            </Button>
          )}
          {!isPhone && actions}
        </div>
      )}

      {/* Tabs — shared @edforge/ui primitive (house standard, accessible) */}
      {!streamOn && !showClose && (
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
      )}

      {showClose ? (
        <div>
          <CloseClassroomPage
            section={section}
            schoolId={schoolId}
            onCancel={() => navigate({ search: { tab: activeTab } as never, replace: true })}
            onClosed={() => navigate({ search: { tab: activeTab } as never, replace: true })}
            onDelete={schedPerms.delete && section.currentEnrollment === 0 ? () => setConfirmDelete(true) : undefined}
          />
        </div>
      ) : (
        <div className="min-h-128" role="tabpanel">
          <Suspense fallback={<TabLoading />}>
          <div key={activeTab}>
              {activeTab === 'overview' && (
                <TabErrorBoundary tabName={t('classrooms.tabs.overview')}>
                  {streamOn ? <ClassroomStreamView section={section} schoolId={schoolId} closed={closed} /> : <OverviewTab section={section} closed={closed} />}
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
                  {streamOn ? <ProgressView section={section} schoolId={schoolId} closed={closed} /> : <ProgressTab section={section} closed={closed} />}
                </TabErrorBoundary>
              )}
          </div>
          </Suspense>
        </div>
      )}

      {deleteSheet}
    </>
  )
  // On a phone the shell's header names the class, with no bar above it.
  if (streamOn && isPhone) {
    return (
      <MobilePageFrame chrome="root" title={title} className="bg-transparent">
        <div className="flex flex-col gap-4">{page}</div>
      </MobilePageFrame>
    )
  }
  return <div className={cn('flex min-h-full flex-col gap-4 p-4 lg:p-5', streamOn && 'lg:px-8 lg:pt-2')}>{page}</div>
}
