/**
 * The family's classroom (AC-08 under errata E-14): a parent or a student
 * reads their class under their own Today, never under /academics, which is
 * staff-only. The Shell lazy-loads this entry (`@edforge/academics/family`)
 * on its Today routes and renders it inside its own router: this file reads
 * only the URL's search, never Academics' routes.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import { useSearch } from '@tanstack/react-router'
import { z } from 'zod'
import { readApiError } from '@edforge/api-client'
import { getSchoolContext, onSchoolChange, type SchoolContextPayload } from '@edforge/config/school-context-channel'
import { EmptyState, type MobilePageBack } from '@edforge/ui'
import { AcademicsPage } from './components/common'
import { ClassroomStreamPage, ClassroomStreamSkeleton } from './components/classrooms/stream/ClassroomStreamPage'
import { ClassesDenied } from './components/school/classes/ClassesStates'
import { gradeName } from './components/school/curriculum/labels'
import { useCurrentAcademicYear, useStudentProfile } from './hooks'
import { useYearExams } from './hooks/useExams'
import { useSection, useStudentSections } from './hooks/useSections'
import { AttendancePane } from './components/students/record/AttendancePane'
import { ResultsPane } from './components/students/record/ResultsPane'
import { usePublishedCards } from './components/students/record/results'
import { useRecordClass } from './components/students/record/useRecordClass'
import { useStudentTerm } from './components/students/record/useStudentTerm'
import { SchedulePattern } from './components/classrooms/stream/SchedulePattern'
import { useClassroomStream } from './components/classrooms/stream/useClassroomStream'
import { sectionTitle } from './lib/classroom-title'
import { useAcademicsI18n } from './lib/i18n'
import { useActiveSchoolId, useAppStore } from './stores/app.store'
import { setActingRole, type RoleContext } from './lib/api'

interface FamilyClassroomProps {
  sectionId: string
  persona: 'parent' | 'student'
  /** The pupil the page is for: a parent's child, or the signed-in student themself. Without it the page reads nothing. */
  childId?: string
  /** Back to the family's Today. */
  back: MobilePageBack
}

function useSchoolFromShell() {
  useEffect(() => {
    const { setActiveSchoolId, setActiveSchoolStatus } = useAppStore.getState()
    const take = ({ schoolId, schoolStatus }: Readonly<SchoolContextPayload>) => {
      if (!schoolId) return
      setActiveSchoolId(schoolId)
      setActiveSchoolStatus(schoolStatus)
    }
    take(getSchoolContext())
    return onSchoolChange(take)
  }, [])
}

/** Every academics read on this page acts in the family role; set before the first query starts. */
function useActingRole(role: RoleContext) {
  setActingRole(role)
  useEffect(() => {
    setActingRole(role)
    return () => setActingRole(undefined)
  }, [role])
}

export default function FamilyClassroom(props: FamilyClassroomProps) {
  const role: RoleContext = props.persona === 'parent' ? 'Parent' : 'Student'
  useActingRole(role)
  // Its own cache: a person who is also staff never sees staff-role answers here, nor leaves family-role ones behind.
  const outer = useQueryClient()
  const [client] = useState(() => new QueryClient({ defaultOptions: outer.getDefaultOptions() }))
  useSchoolFromShell()
  if (!props.childId) {
    return (
      <AcademicsPage kind="pushed" title={props.back.label} titleHidden back={props.back}>
        <ClassesDenied />
      </AcademicsPage>
    )
  }
  return (
    <QueryClientProvider client={client}>
      <FamilyClass {...props} childId={props.childId} />
    </QueryClientProvider>
  )
}

function FamilyClass({ sectionId, persona, childId, back }: FamilyClassroomProps & { childId: string }) {
  const { t } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''
  const search = useSearch({ strict: false }) as { view?: string }
  const validId = useMemo(() => z.string().uuid().safeParse(sectionId).success, [sectionId])
  const { data: section, isLoading, error, refetch } = useSection({ sectionId, schoolId, enabled: validId && !!schoolId })
  const status = readApiError(error).status

  if (status === 403) {
    return (
      <AcademicsPage kind="pushed" title={back.label} titleHidden back={back}>
        <ClassesDenied />
      </AcademicsPage>
    )
  }
  if (isLoading) return <ClassroomStreamSkeleton />
  if (validId && error && status !== 404) {
    return (
      <AcademicsPage kind="pushed" wide title={back.label} titleHidden back={back} state="error" errorTitle={t('classrooms.stream.error')} onRetry={() => void refetch()}>
        {null}
      </AcademicsPage>
    )
  }
  if (!section) {
    return (
      <AcademicsPage kind="pushed" title={back.label} titleHidden back={back}>
        <EmptyState size="page" className="mx-auto max-w-lg" title={t('classrooms.empty.sectionNotFound')} description={t('classrooms.empty.sectionNotFoundDescription')} />
      </AcademicsPage>
    )
  }

  return (
    <ClassroomStreamPage
      section={section}
      schoolId={schoolId}
      persona={persona}
      childId={childId}
      title={sectionTitle(section, (code) => gradeName(code, t))}
      view={search.view === 'progress' ? 'progress' : 'stream'}
      canPost={false}
      canTake={false}
      back={back}
    />
  )
}

/** The student's own pages under the student portal: the same read-only panes the staff record and the class day draw, in the Student role and in their own cache. */
function OwnFrame({ children }: { children: ReactNode }) {
  useActingRole('Student')
  const outer = useQueryClient()
  const [client] = useState(() => new QueryClient({ defaultOptions: outer.getDefaultOptions() }))
  useSchoolFromShell()
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

export function FamilyRecord({ studentId, tab }: { studentId: string; tab: 'results' | 'attendance' }) {
  return (
    <OwnFrame>
      <OwnRecord studentId={studentId} tab={tab} />
    </OwnFrame>
  )
}

function OwnRecord({ studentId, tab }: { studentId: string; tab: 'results' | 'attendance' }) {
  const { t } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''
  const profile = useStudentProfile({ studentId, schoolId: schoolId || undefined, enabled: !!schoolId })
  const title = t(`studentRecord.tabs.${tab}`)
  if (profile.isError) {
    return (
      <AcademicsPage wide title={title} state="error" errorTitle={t('studentRecord.errorAny')} onRetry={() => void profile.refetch()}>
        {null}
      </AcademicsPage>
    )
  }
  if (!profile.data) {
    return (
      <AcademicsPage wide title={title} state="loading">
        {null}
      </AcademicsPage>
    )
  }
  return <OwnRecordBody student={profile.data} schoolId={schoolId} tab={tab} title={title} />
}

function OwnRecordBody({
  student,
  schoolId,
  tab,
  title,
}: {
  student: NonNullable<ReturnType<typeof useStudentProfile>['data']>
  schoolId: string
  tab: 'results' | 'attendance'
  title: string
}) {
  const { t } = useAcademicsI18n()
  const [cardId, setCardId] = useState<string | undefined>()
  const current = useCurrentAcademicYear(schoolId, !!schoolId)
  const yearId = student.currentEnrollment?.academicYearId || current.data?.yearId || ''
  const term = useStudentTerm(student.studentId, schoolId, yearId)
  const klass = useRecordClass(student, schoolId)
  const published = usePublishedCards(student.currentEnrollment?.enrollmentId)
  const exams = useYearExams(schoolId, yearId, !!yearId)
  const grade = student.currentEnrollment?.gradeLevel || student.currentGradeLevel
  const examName = useCallback((id: string) => exams.data?.items.find((e) => e.examId === id)?.examName ?? t('studentRecord.results.exam'), [exams.data, t])
  return (
    <AcademicsPage wide title={title} sub={[student.fullName, klass.name].filter(Boolean).join(' · ')}>
      {tab === 'attendance' ? (
        <AttendancePane term={term} />
      ) : (
        <ResultsPane
          cards={published.cards}
          loading={published.isLoading}
          error={published.isError}
          cardId={cardId}
          onPick={setCardId}
          examName={examName}
          klass={klass}
          gradeLabel={gradeName(grade, t)}
        />
      )}
    </AcademicsPage>
  )
}

export function FamilySchedule({ studentId }: { studentId: string }) {
  return (
    <OwnFrame>
      <OwnSchedule studentId={studentId} />
    </OwnFrame>
  )
}

function OwnSchedule({ studentId }: { studentId: string }) {
  const { t } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''
  const title = t('classrooms.stream.schedule.label')
  const year = useCurrentAcademicYear(schoolId, !!schoolId)
  const yearId = year.data?.yearId ?? ''
  const own = useStudentSections({ studentId, schoolId, academicYearId: yearId, enabled: !!schoolId && !!yearId })
  const sectionId = (own.data ?? []).find((s) => (s.meetings?.length ?? 0) > 0)?.sectionId ?? ''
  const { data: section, isError } = useSection({ sectionId, schoolId, enabled: !!sectionId })
  if (isError || own.isError) {
    return (
      <AcademicsPage wide title={title} state="error" errorTitle={t('classrooms.stream.error')} onRetry={() => void own.refetch()}>
        {null}
      </AcademicsPage>
    )
  }
  if (!yearId || own.isLoading || (sectionId && !section)) {
    return (
      <AcademicsPage wide title={title} state="loading">
        {null}
      </AcademicsPage>
    )
  }
  if (!section) {
    return (
      <AcademicsPage wide title={title}>
        <EmptyState size="page" className="mx-auto max-w-lg" title={t('classrooms.stream.schedule.noClasses')} />
      </AcademicsPage>
    )
  }
  return <OwnScheduleBody section={section} schoolId={schoolId} studentId={studentId} title={title} />
}

function OwnScheduleBody({
  section,
  schoolId,
  studentId,
  title,
}: {
  section: NonNullable<ReturnType<typeof useSection>['data']>
  schoolId: string
  studentId: string
  title: string
}) {
  const stream = useClassroomStream(section, schoolId, 'student', { chunks: 0, progress: false, childId: studentId })
  return (
    <AcademicsPage wide title={title} state={stream.error ? 'error' : stream.loading ? 'loading' : 'ready'} onRetry={stream.retry}>
      <SchedulePattern day={stream.day} subjects={stream.subjects} nowMin={stream.nowMin} />
    </AcademicsPage>
  )
}
