/**
 * Classroom Detail Page: the class as a stream (AC-08). With no tab and no
 * step, the page is the class's Stream or Progress (?view=progress) for the
 * reader's role; ?tab=classwork|people|progress opens that workspace pushed
 * from the stream, and a step (?mode=) owns the screen.
 */

import { namedGrade } from '../../lib/grade-sections'
import { useState, useMemo, useContext, useEffect } from 'react'
import { useParams, useNavigate, useSearch } from '@tanstack/react-router'
import { AlertCircle, AlertTriangle, ArrowLeft } from 'lucide-react'
import { z } from 'zod'
import { readApiError } from '@edforge/api-client'
import { ABACContext, useAcadFlag, usePermission, useResourcePermissions } from '@edforge/abac'
import { Button, InlineAlert, ConfirmSheet, MobilePageFrame, useIsPhone } from '@edforge/ui'
import { useDeleteSection, useSection } from '../../hooks/useSections'
import { ENDED_EMPLOYMENT, flattenStaffData, useSchoolStaff } from '../../hooks/useStaff'
import { courseKeys, useCourse } from '../../hooks/useCourses'
import { useQueryClient } from '@tanstack/react-query'
import { useActiveSchoolId } from '../../stores/app.store'
import { useClassroomStaffWrite } from '../../hooks/useClassroomStaffWrite'
import { PeopleTab } from '../../components/classrooms/people/PeopleTab'
import { ClassroomActionsMenu } from '../../components/classrooms/ClassroomActionsMenu'
import { ClosedClassroomBanner } from '../../components/classrooms/ClosedClassroomBanner'
import { CloseClassroomPage } from '../../components/classrooms/people/CloseClassroomPage'
import { classroomSubtitle, classroomTitle, publishClassroomCrumb } from '../../lib/classroom-title'
import { sortGradeCodes } from '../../schemas/course.form'
import { gradeName } from '../../components/school/curriculum/labels'
import type { CourseResponseDto } from '@aibrains/shared-types'
import { TabErrorBoundary } from '../../components/common/TabErrorBoundary'
import { AcademicsPage } from '../../components/common'
import { ProgressTab } from '../../components/classrooms/progress/ProgressTab'
import { ClassworkTab } from '../../components/classrooms/classwork/ClassworkTab'
import type { ClassroomSearch } from '../../lib/classroom-search'
import { useAcademicsI18n } from '../../lib/i18n'
import { EnterMarksAction } from '../../components/classrooms/classroom-page/EnterMarksAction'
import { findCached } from '../../lib/classroom-glance'
import { recordPersona } from '../../lib/school/studentRecord'
import { isFamily, streamPersona } from '../../lib/classroom-stream'
import { ClassroomStreamPage, ClassroomStreamSkeleton } from '../../components/classrooms/stream/ClassroomStreamPage'
import { ClassesDenied } from '../../components/school/classes/ClassesStates'

type Workspace = 'classwork' | 'people' | 'progress'

function useBackToClasses() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  return { label: t('classrooms.stream.back'), onPress: () => void navigate({ to: '/classrooms', search: { tab: undefined } as never }) }
}

export function ClassroomDetailPage() {
  const params = useParams({ strict: false }) as { sectionId?: string }
  const sectionId = params.sectionId || ''
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const { t } = useAcademicsI18n()
  const isPhone = useIsPhone()
  const queryClient = useQueryClient()
  const back = useBackToClasses()
  const user = useContext(ABACContext)?.user

  const search = useSearch({ strict: false }) as ClassroomSearch
  const canClose = useAcadFlag('acadSectionClosedLock')
  const closing = canClose && search.mode === 'close'
  useEffect(() => {
    if (!canClose && search.mode === 'close') navigate({ search: (search.tab ? { tab: search.tab } : {}) as never, replace: true })
  }, [canClose, search.mode, search.tab, navigate])
  const workspace: Workspace | null = search.tab ?? (search.mode && search.mode !== 'close' ? 'progress' : null)

  // Old Progress links (?view=attendance|gradebook, ?tab=grades|attendance) are mapped by
  // parseClassroomSearch, but the router keeps the raw keys in the URL. Drop them once.
  useEffect(() => {
    const raw = new URLSearchParams(window.location.search)
    const view = raw.get('view')
    const legacyTab = raw.get('tab') === 'grades' || raw.get('tab') === 'attendance'
    const legacyView = view === 'attendance' || view === 'gradebook'
    if (!legacyView && !legacyTab && view !== 'overview') return
    navigate({
      search: ((prev: Record<string, unknown>) => {
        const next: Record<string, unknown> = { ...prev }
        if (legacyView || legacyTab) next.tab = 'progress'
        delete next.view
        return next
      }) as never,
      replace: true,
    })
  }, [navigate])

  const schedPerms = useResourcePermissions('scheduling')
  const gradePerms = useResourcePermissions('grades')
  const canTakeAttendance = usePermission('create', 'attendance')
  const isOnStaff = useClassroomStaffWrite()
  const deleteMutation = useDeleteSection()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const persona = streamPersona(recordPersona(user, schoolId), schedPerms.view)

  const isValidId = useMemo(() => z.string().uuid().safeParse(sectionId).success, [sectionId])

  const { data: section, isLoading, error, refetch } = useSection({
    sectionId,
    schoolId,
    enabled: isValidId && !!schoolId && persona !== null,
  })

  const { data: course } = useCourse({
    courseId: section?.courseId || '',
    schoolId,
    enabled: !!section && !section.subjectArea && !!schoolId,
  })
  const staffQuery = useSchoolStaff(schoolId, !!section?.primaryTeacherId && persona !== null && !isFamily(persona))
  const teacherLeft = useMemo(() => {
    if (!section?.primaryTeacherId) return false
    const match = flattenStaffData(staffQuery.data).find((s) => s.staffId === section.primaryTeacherId)
    return Boolean(match?.employmentStatus && ENDED_EMPLOYMENT.has(match.employmentStatus))
  }, [section?.primaryTeacherId, staffQuery.data])

  const register = !!section?.keepsDailyRegister && !!section.gradeLevel && !section.courseName
  const title = section ? (register ? [gradeName(section.gradeLevel!, t), section.sectionNumber].filter(Boolean).join(' ') : classroomTitle(section)) : ''
  useEffect(() => publishClassroomCrumb(sectionId, title), [sectionId, title])
  const listedCourse = useMemo(
    () => (section?.courseId ? findCached<CourseResponseDto>(queryClient.getQueriesData({ queryKey: courseKeys.lists() }), (c) => c.courseId === section.courseId) : undefined),
    [queryClient, section?.courseId],
  )
  const gradeCode = section ? namedGrade(section.sectionNumber ?? '', sortGradeCodes((course ?? listedCourse)?.gradeLevels ?? []), section.courseName ?? '') || undefined : undefined
  const subtitle = section
    ? classroomSubtitle({ grade: gradeCode ? gradeName(gradeCode, t) : null, subject: section.courseName, teacher: section.primaryTeacherName }, t('classrooms.card.noTeacherAssigned'))
    : ''

  if (persona === null || readApiError(error).status === 403) {
    return (
      <AcademicsPage kind="pushed" title={t('classrooms.stream.back')} titleHidden back={back}>
        <ClassesDenied />
      </AcademicsPage>
    )
  }

  if (isLoading) {
    if (isPhone) {
      return (
        <MobilePageFrame chrome="pushed" title="" back={back} state="loading">
          {null}
        </MobilePageFrame>
      )
    }
    return <ClassroomStreamSkeleton />
  }

  const status = readApiError(error).status
  if (isValidId && error && status !== 404) {
    return (
      <AcademicsPage kind="pushed" wide title={t('classrooms.stream.back')} titleHidden back={back} state="error" errorTitle={t('classrooms.stream.error')} onRetry={() => void refetch()}>
        {null}
      </AcademicsPage>
    )
  }

  if (!isValidId || error || !section) {
    return (
      <div className="flex min-h-full items-center justify-center p-6">
        <div className="text-center">
          <AlertCircle className="mx-auto mb-4 h-12 w-12 text-text-tertiary" />
          <h2 className="mb-2 text-lg font-semibold text-text-primary">{t('classrooms.empty.sectionNotFound')}</h2>
          <p className="mb-4 text-sm text-text-secondary">{t('classrooms.empty.sectionNotFoundDescription')}</p>
          <Button variant="primary" onClick={() => navigate({ to: '/classrooms', search: { tab: undefined } })}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t('classrooms.stream.backToClasses')}
          </Button>
        </div>
      </div>
    )
  }

  // Read-only here only while the flag is on; the server refuses writes once its own lock enforces.
  const closed = canClose && section.status === 'closed'
  const onStaff = isOnStaff({ teacherId: section.primaryTeacherId, coTeacherIds: section.coTeacherIds ?? [] })
  const offerClose = canClose && schedPerms.delete && (!closed || section.currentEnrollment > 0)
  const showClose = closing && offerClose
  const family = isFamily(persona)
  const toStream = () => void navigate({ search: {} as never, replace: true })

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

  const actions =
    schedPerms.edit && !family ? (
      <ClassroomActionsMenu
        onEdit={closed ? undefined : () => navigate({ to: `/classrooms/${sectionId}/edit` })}
        onRosterPdf={() => navigate({ search: { tab: 'people', mode: 'roster' } as never })}
        onClose={offerClose ? () => navigate({ search: { ...(workspace && { tab: workspace }), mode: 'close' } as never }) : undefined}
        onDelete={schedPerms.delete ? () => setConfirmDelete(true) : undefined}
        canDelete={section.currentEnrollment === 0}
      />
    ) : undefined
  const markable = !closed && !family && (gradePerms.create || onStaff)

  if (showClose) {
    const leave = () => navigate({ search: (workspace && search.tab ? { tab: workspace } : {}) as never, replace: true })
    return (
      <AcademicsPage kind="pushed" wide title={title} back={{ label: title, onPress: leave }}>
        <CloseClassroomPage
          section={section}
          schoolId={schoolId}
          onCancel={leave}
          onClosed={leave}
          onDelete={schedPerms.delete && section.currentEnrollment === 0 ? () => setConfirmDelete(true) : undefined}
        />
        {deleteSheet}
      </AcademicsPage>
    )
  }

  // Taking attendance is a task screen of its own: no class head.
  if (search.mode === 'attendance') {
    return (
      <div className="flex min-h-full flex-col p-4 phone:p-0 lg:p-5">
        <TabErrorBoundary tabName={t('classrooms.tabs.progress')}>
          <ProgressTab section={section} closed={closed} />
        </TabErrorBoundary>
        {deleteSheet}
      </div>
    )
  }

  const closedBanner = closed ? <ClosedClassroomBanner section={section} schoolId={schoolId} canReopen={schedPerms.delete} /> : null
  const leftAlert = teacherLeft && !family ? (
    <InlineAlert variant="warning" icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />} title={t('school.classrooms.teacherLeft')}>
      <span className="block">{t('school.classrooms.teacherLeftBanner', { name: section.primaryTeacherName || t('classrooms.card.noTeacherAssigned') })}</span>
      {schedPerms.edit && !closed && (
        <Button variant="outline" size="sm" className="mt-2" onClick={() => navigate({ to: `/classrooms/${sectionId}/edit` })}>
          {t('school.classrooms.assignTeacher')}
        </Button>
      )}
    </InlineAlert>
  ) : null

  if (workspace && !family) {
    const content = (
      <TabErrorBoundary tabName={t(`classrooms.tabs.${workspace}`)}>
        {workspace === 'people' && <PeopleTab section={section} closed={closed} />}
        {workspace === 'progress' && <ProgressTab section={section} closed={closed} />}
        {workspace === 'classwork' && <ClassworkTab section={section} />}
      </TabErrorBoundary>
    )
    if (isPhone && search.mode) {
      return (
        <div className="min-h-full bg-background-primary px-4 pb-8 pt-3">
          {content}
          {deleteSheet}
        </div>
      )
    }
    return (
      <AcademicsPage kind="pushed" wide title={t(`classrooms.tabs.${workspace}`)} sub={[title, subtitle, closed ? t('classrooms.closed.status') : undefined].filter(Boolean).join(' · ')} back={{ label: title, onPress: toStream }} menu={actions} className="gap-4">
        {closedBanner}
        {content}
        {deleteSheet}
      </AcademicsPage>
    )
  }

  return (
    <>
      <ClassroomStreamPage
        section={section}
        schoolId={schoolId}
        persona={persona}
        title={title}
        view={search.view === 'progress' ? 'progress' : 'stream'}
        canPost={!closed && !family && (schedPerms.edit || onStaff)}
        canTake={!closed && !family && canTakeAttendance}
        menu={
          markable || actions ? (
            <>
              {markable && !isPhone && <EnterMarksAction section={section} schoolId={schoolId} />}
              {actions}
            </>
          ) : undefined
        }
        notices={
          closedBanner || leftAlert ? (
            <div className="mb-5 flex flex-col gap-3">
              {closedBanner}
              {leftAlert}
            </div>
          ) : undefined
        }
      />
      {deleteSheet}
    </>
  )
}
