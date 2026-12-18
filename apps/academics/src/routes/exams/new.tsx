/**
 * Plan an exam — /academics/exams/new (AC-13). A static route, so it outranks
 * /exams/$examId; /exams/plan redirects here. Needs exams:create. Every state
 * (no access, loading, the calendar unread) is drawn here, in one place.
 */
import { Lock } from 'lucide-react'
import { readApiError } from '@edforge/api-client/errors'
import { Button, EmptyState, ErrorState, Skeleton, useIsPhone, useTaskFrame } from '@edforge/ui'
import { useNavigate } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { NoCurrentAcademicYearEmptyState } from '../../components/common'
import { PlanExamPage } from '../../components/exams/plan/PlanExamPage'
import { useExamsContext } from '../../hooks/useExamsContext'
import { useYearExams } from '../../hooks/useExams'
import { useAllSchoolCourses } from '../../hooks/useCourses'
import { useSchoolCalendarRange } from '../../hooks/useDayStatus'
import { useSchoolProfile } from '../../hooks/useSchool'
import { useTermOfferings } from '../../hooks/useTermOfferings'
import { addDays, nextExam } from '../../lib/exams/plan-exam'
import { useAcademicsI18n } from '../../lib/i18n'
import type { CourseResponseDto } from '@aibrains/shared-types'

export function ExamCreatePage() {
  const { t } = useAcademicsI18n()
  const k = (key: string) => t(`examModule.planExam.${key}`)
  const phone = useIsPhone()
  const ctx = useExamsContext()
  const allowed = ctx.perms.create
  const year = useYearExams(ctx.schoolId, ctx.academicYearId, ctx.perms.view && allowed)
  const exams = year.data?.items ?? []
  const suggestion = ctx.terms.length && !year.isLoading ? nextExam(ctx.terms, ctx.pattern, exams) : null
  const term = ctx.terms.find((tm) => tm.id === suggestion?.termId) ?? ctx.terms[0]
  const offerings = useTermOfferings(ctx.schoolId, ctx.academicYearId, allowed)
  const courses = useAllSchoolCourses(ctx.schoolId, {}, allowed && !!ctx.schoolId)
  const from = term ? (term.startDate > ctx.today || ctx.today > term.endDate ? term.startDate : ctx.today) : ''
  const to = ctx.terms.length ? ctx.terms[ctx.terms.length - 1]!.endDate : from ? addDays(from, 90) : ''
  const calendar = useSchoolCalendarRange(ctx.schoolId, from, to, allowed && !!from)
  const profile = useSchoolProfile(ctx.schoolId || null)

  if (!ctx.yearLoading && !ctx.year) return <TaskState title={k('title')}><div className="p-6"><NoCurrentAcademicYearEmptyState /></div></TaskState>
  if (!allowed || readApiError(year.error).status === 403) {
    return <TaskState title={k('title')}><div className="p-6"><EmptyState icon={<Lock className="h-6 w-6" aria-hidden="true" />} title={k('refused.title')} description={k('refused.body')} /></div></TaskState>
  }
  if (calendar.isError || year.isError || courses.isError) {
    return (
      <TaskState title={k('title')}>
        <div className="p-6">
          <ErrorState
            size="page"
            title={k('error.title')}
            action={
              <Button variant="secondary" onClick={() => { void calendar.refetch(); void year.refetch(); courses.retry() }}>
                {k('error.retry')}
              </Button>
            }
          />
        </div>
      </TaskState>
    )
  }
  const loading = ctx.yearLoading || ctx.termsLoading || ctx.patternLoading || ctx.gradesLoading || year.isLoading || courses.isLoading || offerings.isLoading || (!!from && calendar.isLoading)
  if (loading) {
    return (
      <TaskState title={k('title')}>
        <div role="status" aria-label={k('loading')} className={phone ? 'flex flex-col gap-3 px-4 pt-14' : 'mx-auto flex max-w-5xl flex-col gap-3 px-6 pt-16'}>
          <Skeleton className="h-[4.5rem] w-full rounded-[1.125rem]" />
          <Skeleton className="h-[8.75rem] w-full rounded-[1.125rem]" />
          <Skeleton className="h-[7.5rem] w-full rounded-[1.125rem]" />
        </div>
      </TaskState>
    )
  }
  if (ctx.terms.length === 0) return <TaskState title={k('title')}><div className="p-6"><EmptyState title={k('noTerm')} /></div></TaskState>
  return (
    <PlanExamPage
      ctx={ctx}
      yearExams={exams}
      courses={courses.courses as unknown as CourseResponseDto[]}
      offerings={offerings.data ?? null}
      calendar={calendar.data ?? new Map()}
      suggestion={suggestion}
      school={profile.data?.name ?? ''}
    />
  )
}

/** A state of the task screen still names the task in the shell's bar, with its Cancel. */
function TaskState({ title, children }: { title: string; children: ReactNode }) {
  const navigate = useNavigate()
  useTaskFrame({ title, onCancel: () => void navigate({ to: '/exams', search: {} as never }) })
  return <>{children}</>
}
