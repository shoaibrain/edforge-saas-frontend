/**
 * CloseClassroomPage — closing a classroom as a page step (?mode=close), in
 * place of today's Deactivate, which reports success and changes nothing.
 *
 * 1. Where each group of students goes: students in the course's grades can
 *    move to a classroom of the same course with seats, or end their place
 *    here; students from other grades end their place here.
 * 2. The closing date (school calendar, today by default) and a reason.
 * 3. What stays.
 *
 * Closing sends one POST /sections/:id/close: the in-grade students move to
 * the chosen classroom, every other place ends on the closing date.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Archive, Check, Users } from 'lucide-react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { Button, DateInput, InlineAlert, RadioGroup, Select } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useCourse } from '../../../hooks/useCourses'
import { useAllSchoolSections, useCloseSection, useSectionRoster } from '../../../hooks/useSections'
import { isGradeInList } from '../../../lib/course-rules'
import { CLOSE_REASONS, closeRefusal, type CloseReasonChoice } from '../../../lib/classroom-lifecycle'
import { sameCourseClassrooms } from '../../../lib/add-students'
import { classroomTitle } from '../../../lib/classroom-title'
import { firstName, gradeCounts } from '../../../lib/people-insights'
import { longDate } from '../../../lib/school-date'
import { gradeLabel } from './PeopleViews'
import { schoolToday } from '@edforge/date-utils'

const REASONS = Object.keys(CLOSE_REASONS) as CloseReasonChoice[]
const END_HERE = 'end'
const NAMES_SHOWN = 4

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`close-step-${n}`} className="flex flex-col gap-3 border-t border-[rgb(var(--border-secondary))] px-6 py-5">
      <h3 id={`close-step-${n}`} className="flex items-center gap-2 font-semibold text-[rgb(var(--text-primary))]">
        <span className="grid h-6 w-6 place-items-center rounded-full bg-[rgb(var(--tint-soft))] text-xs font-bold text-[rgb(var(--tint-ink))]" aria-hidden="true">
          {n}
        </span>
        {title}
      </h3>
      {children}
    </section>
  )
}

export function CloseClassroomPage({
  section,
  schoolId,
  onCancel,
  onClosed,
  onDelete,
}: {
  section: SectionResponseDto
  schoolId: string
  onCancel: () => void
  onClosed: () => void
  /** Offered when the classroom has no students and the user may delete. */
  onDelete?: () => void
}) {
  const { t } = useAcademicsI18n()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const regional = getSchoolContext().resolvedSettings
  const calendar = regional?.calendarSystem ?? 'gregorian'
  const today = schoolToday(regional?.timezone)
  const [closesOn, setClosesOn] = useState(today)
  const [reason, setReason] = useState<CloseReasonChoice>('endOfYear')
  const [moveTo, setMoveTo] = useState<string | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const close = useCloseSection()

  const roster = useSectionRoster({ sectionId: section.sectionId, schoolId, enabled: !!schoolId })
  const course = useCourse({ courseId: section.courseId ?? '', schoolId, enabled: !!section.courseId })
  const others = useAllSchoolSections(schoolId, section.academicYearId)
  const { sections } = others
  // Until the students, the course and the other classrooms have answered,
  // "nobody" and "no other classroom" are not known.
  const failed = (roster.isError && !roster.data) || (!!section.courseId && course.isError && !course.data) || others.isError
  const ready = !failed && !!roster.data && (!section.courseId || !!course.data) && !others.isLoading
  const retry = () => {
    void roster.refetch()
    void course.refetch()
    others.retry()
  }
  const courseGrades = useMemo(() => course.data?.gradeLevels ?? [], [course.data])
  const title = classroomTitle(section)

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  const students = roster.data?.students ?? []
  const inGrade = students.filter((s) => courseGrades.length === 0 || (s.currentGradeLevel && isGradeInList(s.currentGradeLevel, courseGrades)))
  const otherGrades = students.filter((s) => !inGrade.includes(s))
  const gradesOf = (list: typeof students) => gradeCounts(list.map((s) => ({ grade: s.currentGradeLevel ?? '' }))).map((g) => gradeLabel(g.grade, t))
  const inGradeList = gradesOf(inGrade)
  const otherGradeList = gradesOf(otherGrades)
  const names = (list: typeof students) => {
    const first = list.slice(0, NAMES_SHOWN).map((s) => firstName(s.studentName ?? s.studentNumber ?? ''))
    return list.length > NAMES_SHOWN ? `${first.join(', ')} +${list.length - NAMES_SHOWN}` : first.join(', ')
  }

  const targets = useMemo(
    () =>
      sameCourseClassrooms(section, sections).map((s) => {
        const free = s.maxEnrollment ? s.maxEnrollment - (s.currentEnrollment ?? 0) : Number.POSITIVE_INFINITY
        const parts = [classroomTitle(s), s.primaryTeacherName].filter(Boolean)
        const enough = free >= inGrade.length
        return {
          value: s.sectionId,
          label: parts.join(' · '),
          description: Number.isFinite(free)
            ? enough
              ? t('classrooms.close.seatsFree', { count: free })
              : t('classrooms.close.notEnoughSeats', { count: Math.max(0, free) })
            : undefined,
          disabled: !enough,
        }
      }),
    [section, sections, inGrade.length, t],
  )
  const moveChoice = moveTo ?? targets.find((o) => !o.disabled)?.value ?? END_HERE
  const isToday = closesOn === today

  const submit = async () => {
    setRefused(null)
    const moving = moveChoice !== END_HERE && inGrade.length > 0
    try {
      const result = await close.mutateAsync({
        sectionId: section.sectionId,
        schoolId,
        body: {
          endDate: closesOn,
          reason: CLOSE_REASONS[reason],
          ...(moving && { moves: [{ studentIds: inGrade.map((s) => s.studentId), toSectionId: moveChoice }] }),
          endRemaining: true,
        },
      })
      toast.success(t('classrooms.close.done', { name: title }), {
        description: t('classrooms.close.doneCounts', { moved: result.moved, ended: result.ended }),
      })
      onClosed()
    } catch (err) {
      setRefused(closeRefusal(err, t, (id) => {
        const other = sections.find((s) => s.sectionId === id)
        return other ? classroomTitle(other) : undefined
      }))
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] shadow-lg">
      <div className="flex items-center gap-3 px-6 py-5">
        <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]" aria-hidden="true">
          <Archive className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 ref={headingRef} tabIndex={-1} className="text-xl font-semibold text-[rgb(var(--text-primary))] !outline-none">
            {t('classrooms.close.title', { name: title })}
          </h2>
          <p className="text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.close.subtitle')}</p>
        </div>
      </div>

      <Step n={1} title={!ready ? t('classrooms.close.studentsTitle') : students.length > 0 ? t('classrooms.close.whereTitle', { count: students.length }) : t('classrooms.close.noStudentsTitle')}>
        {failed ? (
          <InlineAlert variant="danger">
            <span className="flex flex-wrap items-center gap-3">
              {t('classrooms.close.loadFailed')}
              <button type="button" className="font-semibold underline" onClick={retry}>{t('classrooms.people.add.retry')}</button>
            </span>
          </InlineAlert>
        ) : !ready ? (
          <div className="h-16 animate-pulse rounded-xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
        ) : students.length === 0 ? (
          <p className="text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.close.noStudentsBody')}</p>
        ) : (
          <>
            {inGrade.length > 0 && (
              <div className="flex gap-3 rounded-xl bg-[rgb(var(--background-primary))] px-4 py-3">
                <Users className="mt-0.5 h-4 w-4 flex-none text-[rgb(var(--tint-ink))]" aria-hidden="true" />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <p className="text-sm">
                    <b className="font-semibold text-[rgb(var(--text-primary))]">
                      {courseGrades.length > 0 && inGradeList.length > 0
                        ? t('classrooms.close.inGradeGroup', { count: inGrade.length, grades: inGradeList.join(', ') })
                        : t('classrooms.close.allGroup', { count: inGrade.length })}
                    </b>{' '}
                    <span className="text-[rgb(var(--text-tertiary))]">· {names(inGrade)}</span>
                  </p>
                  {targets.length > 0 ? (
                    <Select
                      label={t('classrooms.close.moveTo')}
                      optionalText={null}
                      value={moveChoice}
                      onChange={(v) => v && setMoveTo(v)}
                      options={[...targets, { value: END_HERE, label: t('classrooms.close.endHere') }]}
                      className="max-w-md"
                    />
                  ) : (
                    <p className="text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.close.noTargets')}</p>
                  )}
                </div>
              </div>
            )}
            {otherGrades.length > 0 && (
              <div className="flex gap-3 rounded-xl bg-[rgb(var(--background-primary))] px-4 py-3">
                <Users className="mt-0.5 h-4 w-4 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="text-sm">
                    <b className="font-semibold text-[rgb(var(--text-primary))]">{t('classrooms.close.otherGradesGroup', { count: otherGrades.length })}</b>{' '}
                    <span className="text-[rgb(var(--text-tertiary))]">· {otherGradeList.join(', ')}</span>
                  </p>
                  <p className="text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.close.otherGradesBody', { course: section.courseName ?? '' })}</p>
                </div>
              </div>
            )}
          </>
        )}
      </Step>

      <Step n={2} title={t('classrooms.close.whenTitle')}>
        <div className="flex flex-wrap items-start gap-6">
          <div className="w-64">
            <DateInput
              id="close-date"
              label={t('classrooms.close.closesOn')}
              value={closesOn}
              onChange={(d) => setClosesOn(d || today)}
              calendarSystem={calendar}
              today={today}
              max={today}
            />
          </div>
          <fieldset className="flex min-w-0 flex-1 flex-col gap-1.5">
            <legend className="mb-1.5 text-sm font-medium text-[rgb(var(--text-secondary))]">{t('classrooms.close.reason')}</legend>
            <RadioGroup
              name="close-reason"
              direction="horizontal"
              value={reason}
              onChange={(v) => setReason(v as CloseReasonChoice)}
              options={REASONS.map((r) => ({ value: r, label: t(`classrooms.close.reasons.${r}`) }))}
            />
          </fieldset>
        </div>
      </Step>

      <Step n={3} title={t('classrooms.close.staysTitle')}>
        <ul className="flex flex-col gap-2 text-sm text-[rgb(var(--text-secondary))]">
          {(['stayRecords', 'stayReadOnly', 'stayReopen'] as const).map((k) => (
            <li key={k} className="flex items-start gap-2.5">
              <Check className="mt-0.5 h-4 w-4 flex-none text-[rgb(var(--tint-ink))]" aria-hidden="true" />
              {t(`classrooms.close.${k}`)}
            </li>
          ))}
        </ul>
      </Step>

      {refused && (
        <div className="border-t border-[rgb(var(--border-secondary))] px-6 py-4">
          <InlineAlert variant="danger" title={t('classrooms.close.refusedTitle')}>
            {refused}
          </InlineAlert>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))] px-6 py-4">
        <Button variant="danger" onClick={submit} isLoading={close.isPending} disabled={close.isPending || !ready}>
          {isToday ? t('classrooms.close.closeToday') : t('classrooms.close.closeOn', { date: longDate(closesOn, calendar) })}
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={close.isPending}>
          {t('classrooms.close.cancel')}
        </Button>
        <span className="flex-1" />
        {onDelete && (
          <p className="text-sm text-[rgb(var(--text-secondary))]">
            {t('classrooms.close.deleteInstead')}{' '}
            <button type="button" onClick={onDelete} className="font-semibold text-[rgb(var(--state-danger-fg))] underline-offset-2 hover:underline">
              {t('classrooms.close.deleteLink')}
            </button>
          </p>
        )}
      </div>
    </div>
  )
}
