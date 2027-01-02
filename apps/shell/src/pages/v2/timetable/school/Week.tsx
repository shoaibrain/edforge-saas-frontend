/** A week in full, days down and periods across: a class's, or the teacher's own. */
import { Fragment, useCallback, useEffect, useMemo } from 'react'
import { cn, ErrorState, Skeleton } from '@edforge/ui'
import { useSectionsSummary } from '@edforge/api-client/hooks'
import { useTimetableRange } from '../../../../hooks/useTimetableRange'
import { plural } from '../../today/model/words'
import { className, gradeOf, takes, type DayPlan } from './model'
import { PeriodHead, gridOf, wallBox } from './Wall'
import type { ClassOf } from './classes'
import { shortDay, type SchoolDay } from './days'
import { useExamDays } from './useExamDay'

export function Week({
  schoolId,
  days,
  shape,
  cls,
  classes: classesById,
}: {
  schoolId: string
  days: readonly SchoolDay[]
  /** The day on screen, for the periods and lunch the columns follow. */
  shape: DayPlan
  /** A class's week; without it, the signed-in teacher's. */
  cls?: string
  classes: ReadonlyMap<string, ClassOf>
}) {
  const range = useTimetableRange(schoolId, {
    from: days[0].date,
    to: days[days.length - 1].date,
    scope: cls ? 'school' : 'me',
  })
  const { hasNextPage, isFetchingNextPage, isError, fetchNextPage } = range
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && !isError) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, isError, fetchNextPage])
  // A week names a lesson's teacher only when it is not the class's own: the section with no course keeps the class.
  const sections = useSectionsSummary(schoolId, {}, { canRead: !!cls })
  const homeroom = sections.data?.items.find((s) => !s.courseName && className(s.sectionName ?? '') === cls)
  const { sittings } = useExamDays(
    schoolId,
    useMemo(() => days.map((d) => d.date), [days]),
  )
  const labelOf = useCallback((p: { sectionId: string; sectionName: string }) => classesById.get(p.sectionId)?.name ?? className(p.sectionName), [classesById])
  const byDay = useMemo(() => {
    const items = range.data?.pages.flatMap((p) => p.items) ?? []
    return days.map((d) => items.filter((p) => p.date === d.date && (!cls || labelOf(p) === cls)))
  }, [range.data, days, cls, labelOf])

  if (isError && (!range.data || hasNextPage))
    return <ErrorState title="The timetable couldn't load" description="The school's server didn't answer. Nothing you entered was lost. Check the connection, then try again." onRetry={() => void (hasNextPage ? fetchNextPage() : range.refetch())} />
  if (range.isPending || hasNextPage) return <Skeleton className="h-96 rounded-2xl" />

  const lessons = byDay.flat()
  // A split period, or one lesson recorded twice, is one lesson.
  const count = new Set(lessons.map((p) => `${p.date}:${p.classPeriodId}`)).size
  const taught = [...new Set(lessons.map(labelOf))].join(', ')
  const rooms = [...new Set(lessons.map((p) => p.room).filter(Boolean))]
  const summary = cls
    ? [
        [cls, rooms.length === 1 ? rooms[0] : ''].filter(Boolean).join(', '),
        homeroom?.primaryTeacherName ? `homeroom teacher ${homeroom.primaryTeacherName}` : '',
      ]
        .filter(Boolean)
        .join(' · ') + ` · ${plural(count, 'lesson')} a week${lessons.every((p) => p.staff.length) ? ', all with a teacher' : ''}.`
    : `${plural(count, 'lesson')} this week${taught ? ` across ${taught}` : ''}.`
  return (
    <>
      <p className="mx-1 mb-4 mt-0 text-phone-footnote leading-4.5 text-text-secondary">{summary}</p>
      <section aria-label={cls ? `${cls}’s week` : 'Your week'} className={cn('rounded-2xl bg-background-secondary pb-2 pt-1', wallBox(shape))}>
        <PeriodHead plan={shape} />
        {days.map((day, d) => {
          const columns = shape.periods.map((p, i) => ({
            period: p,
            paper: cls ? sittings.find((s) => s.date === day.date && s.grades.includes(gradeOf(cls)) && takes(s, p)) : undefined,
            here: byDay[d].filter((x) => x.classPeriodId === p.id),
            lunch: shape.lunch?.after === i,
          }))
          return (
            <div
              key={day.date}
              style={gridOf(shape)}
              className="grid min-h-13 items-center gap-x-1 border-t-[0.5px] border-separator px-3 first-of-type:border-t-0"
            >
              <span className="text-phone-footnote font-semibold">{shortDay(day.date)}</span>
              {columns.map(({ period, here, lunch, paper }) => {
                const lesson = here[0]
                const subjects = [...new Set(here.map((x) => x.courseName).filter(Boolean))].sort().join(' / ')
                return (
                <Fragment key={period.id}>
                  {paper ? (
                    <span className="min-w-0 overflow-hidden text-ellipsis px-2 py-1.5 text-xs font-semibold leading-4.5">
                      <i aria-hidden="true" className="mr-1.5 inline-block h-1.75 w-1.75 rounded-full bg-[rgb(var(--area-academics-mark))] align-[1px]" />
                      Exam
                      <small className="block text-xs font-normal leading-4 text-text-tertiary">{paper.subject} paper</small>
                    </span>
                  ) : lesson ? (
                    <span className="min-w-0 overflow-hidden text-ellipsis px-2 py-1.5 text-xs leading-4.5">
                      {cls ? subjects || cls : `${subjects} · ${labelOf(lesson)}`}
                      <small className="block text-xs leading-4 text-text-tertiary">
                        {cls
                          ? [...new Set(here.flatMap((x) => x.staff).filter((s) => s.staffId !== homeroom?.primaryTeacherId).map((s) => s.name).filter(Boolean))].join(', ')
                          : lesson.room}
                      </small>
                    </span>
                  ) : (
                    <span className="px-2 text-xs text-text-tertiary">Free</span>
                  )}
                  {lunch && <span aria-hidden="true" />}
                </Fragment>
                )
              })}
            </div>
          )
        })}
      </section>
    </>
  )
}
