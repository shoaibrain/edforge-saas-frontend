/**
 * Academics on an upright phone (/academics, #756 §6.2, board A1): the large
 * title, a 2 × 2 grid of tiles that each open their place (Students, Classes,
 * Exams, Curriculum), "Attendance by grade", and the tertiary row that opens
 * the account sheet, where the school year, periods, grades and rooms are set
 * up. No greeting, slab or month strip (A-2, A-3). A phone on its side keeps
 * the school-year overview (`PhoneOverview`).
 *
 * Reads, all shared with the places the tiles open and seeded from Today's
 * reads where the shell made them: the year's classrooms and courses, the
 * day's attendance overview (`usePhoneClasses`); the dashboard overview's
 * enrolment; the year's exams; the school's grades. Each figure shows only
 * what its read returns: a quiet bar while it is being read, a dash once it
 * cannot be known (no permission, or the read failed), and no zero standing
 * in for either.
 */
import { useMemo, type ReactNode } from 'react'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { BookOpen, ClipboardCheck, GraduationCap, Presentation } from 'lucide-react'
import { usePermission, useResourcePermissions } from '@edforge/abac'
import { openAccountSheet } from '@edforge/config/account-sheet'
import { LOW_ATTENDANCE_THRESHOLD } from '@edforge/config/attendance'
import { EmptyState, Figure, GroupedList, MobilePageFrame, OverviewTile, SetupRow } from '@edforge/ui'
import { useAcademicsI18n, usePhoneDigits, usePhoneNumber } from '../../../lib/i18n'
import { useAcademicsOverview } from '../../../hooks/useAcademicsOverview'
import { useYearExams } from '../../../hooks/useExams'
import { useAllSchoolCourses } from '../../../hooks/useCourses'
import { useSchoolEnabledGradeOptions } from '../../../hooks/useGradeOptions'
import { sortGradeCodes } from '../../../schemas/course.form'
import { courseFacts } from '../../../lib/school/curriculum'
import { examBuckets } from '../../../lib/exams/buckets'
import { attendanceByGrade, classesByDay, type GradeDay, type GradeSection } from '../../../lib/grade-sections'
import { usePhoneClasses } from '../../school/classrooms/usePhoneClasses'
import { gradeName } from '../../school/curriculum/labels'

/** A figure still being read: a quiet bar, never a zero. */
function Pending() {
  return <span aria-hidden="true" className="inline-block h-6 w-12 rounded-md bg-[rgb(var(--track))] align-middle" />
}

/** A figure that cannot be known: a dash, said as "Not available". */
function Unknown({ label }: { label: string }) {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">{label}</span>
    </>
  )
}

export function PortraitOverview() {
  const { t } = useAcademicsI18n()
  const n = usePhoneNumber()
  const digits = usePhoneDigits()
  const navigate = useNavigate()
  const router = useRouter()
  const k = (key: string, o?: Record<string, unknown>) => t(`moduleOverview.phone.portrait.${key}`, o)
  const link = (to: string) => ({ href: router.buildLocation({ to } as never).publicHref, onPress: () => void navigate({ to } as never) })

  const classes = usePhoneClasses()
  const { schoolId, yearId } = classes
  const canStudents = usePermission('view', 'students', schoolId || undefined)
  const canExams = usePermission('view', 'exams', schoolId || undefined)
  const coursePerms = useResourcePermissions('courses')
  const overview = useAcademicsOverview(schoolId || null, yearId || undefined)
  const exams = useYearExams(schoolId, yearId, canExams && !!yearId)
  const courses = useAllSchoolCourses(schoolId)
  const schoolGrades = useSchoolEnabledGradeOptions(schoolId || null)

  const curriculum = useMemo(() => {
    if (courses.isError || courses.isLoading || schoolGrades.isLoading) return null
    const active = courseFacts(courses.courses, schoolGrades.options.map((o) => o.value)).filter((f) => f.course.isActive !== false)
    return { courses: active.length, toCheck: active.filter((f) => f.checks.length > 0).length }
  }, [courses.courses, courses.isError, courses.isLoading, schoolGrades.options, schoolGrades.isLoading])

  // The Exams list's "ready to publish", counted in exams (L-23); its cards are not read here.
  const ready = useMemo(() => (exams.data ? examBuckets(exams.data.items).readyIds.length : null), [exams.data])

  const byGrade: GradeDay[] = useMemo(() => {
    if (!classes.dayKnown) return []
    const enrolled = overview.enrollmentByGradeLevel
    const codes = sortGradeCodes([...new Set([...Object.keys(enrolled ?? {}), ...Object.keys(classes.byGrade ?? {})])])
    return attendanceByGrade({ grades: codes, enrolled, byGrade: classes.byGrade, sections: classes.sections, schoolDay: classes.schoolDay })
  }, [classes.dayKnown, classes.byGrade, classes.sections, classes.schoolDay, overview.enrollmentByGradeLevel])

  if (!classes.yearsLoading && !classes.hasYear && !classes.error) {
    return (
      <MobilePageFrame title={k('title')} chrome="root" titleDisplay="hidden">
        <EmptyState size="card" title={t('moduleOverview.phone.noYear')} />
      </MobilePageFrame>
    )
  }

  const unknown = <Unknown label={k('unavailable')} />
  // Until the year is known the reads that need it have not started: still pending.
  const studentsFigure = overview.totalEnrolled !== null ? n(overview.totalEnrolled) : classes.yearsLoading || overview.isLoading ? <Pending /> : unknown
  const examsFigure = ready !== null ? n(ready) : classes.yearsLoading || exams.isLoading ? <Pending /> : unknown
  // A failed read is not an empty school: a dash, never 0.
  const classesFigure = classes.error ? unknown : classes.loading ? <Pending /> : n(classes.sections.length)
  const curriculumFigure = curriculum ? n(curriculum.courses) : courses.isError ? unknown : <Pending />
  // As on Today: a once-a-day school counts its register classrooms, and with none marked the
  // figure is not known, so there is no note (#779 QA). The Classes list keeps every row.
  const registerIds = classes.mode === 'daily_presence' ? new Set(classes.rows.filter((r) => r.register).map((r) => r.id)) : null
  // The classroom half of the one attendance sentence (S3-03, L-2): "4 of 10 classrooms taken".
  const day = !classes.dayKnown || registerIds?.size === 0 ? null : classesByDay(classes.sections)
  const counted = (list: readonly GradeSection[]) => list.filter((s) => !registerIds || s.classroomIds.some((id) => registerIds.has(id))).length
  const notMarked = day ? counted(day.notMarked) : null
  const taken = day ? counted(day.marked) : 0
  const classesNote: { note?: ReactNode; tone?: 'warning' } =
    classes.error || notMarked === null || !classes.schoolDay || classes.sections.length === 0 || taken + notMarked === 0
      ? {}
      : notMarked > 0
        ? { note: <Figure name="classroomsTaken" value={`${taken}/${taken + notMarked}`}>{k('classroomsTaken', { taken: n(taken), total: n(taken + notMarked) })}</Figure>, tone: 'warning' }
        : { note: k('allTaken', { total: n(taken) }) }

  return (
    <MobilePageFrame title={k('title')} chrome="root" titleDisplay="hidden">
      <div className="grid grid-cols-2 gap-3 px-4 pt-1">
        {canStudents && (
          <OverviewTile
            tone="violet"
            icon={GraduationCap}
            label={k('students')}
            figure={<Figure name="students" value={overview.totalEnrolled}>{studentsFigure}</Figure>}
            // Says what it counts: this year's enrolments, not every active student record (#777 QA 6a).
            note={overview.totalEnrolled !== null ? k('enrolledThisYear') : undefined}
            {...link('/students')}
          />
        )}
        <OverviewTile
          tone="teal"
          icon={Presentation}
          label={k('classes')}
          figure={classesFigure}
          note={classesNote.note}
          noteTone={classesNote.tone}
          {...link('/classrooms')}
        />
        {canExams && (
          <OverviewTile
            tone="blue"
            icon={ClipboardCheck}
            label={k('exams')}
            figure={<Figure name="readyToPublish" value={ready}>{examsFigure}</Figure>}
            note={ready !== null ? k('examsReady', { count: ready }) : undefined}
            noteTone={ready ? 'info' : undefined}
            {...link('/exams')}
          />
        )}
        <OverviewTile
          tone="gold"
          icon={BookOpen}
          label={k('curriculum')}
          figure={curriculumFigure}
          note={curriculum ? (coursePerms.edit && curriculum.toCheck > 0 ? k('coursesToCheck', { count: curriculum.courses, value: n(curriculum.toCheck) }) : k('courses', { count: curriculum.courses })) : undefined}
          {...link('/curriculum')}
        />
      </div>

      {byGrade.length > 0 && (
        <div className="mt-6">
          <h2 className="m-0 px-5 pb-2 text-xl font-bold leading-tight text-[rgb(var(--text-primary))]">
            {k('byGrade')}
          </h2>
          <GroupedList aria-label={k('byGrade')}>
            {byGrade.map((g) => {
              const label = digits(gradeName(g.grade, t))
              const rate = g.state === 'rate' ? g.rate : null
              return (
                <li
                  key={g.grade}
                  aria-label={rate !== null ? k('gradeRate', { grade: label, rate: n(rate) }) : k('gradeNotTaken', { grade: label })}
                  className="grid min-h-11.5 grid-cols-[6.5rem_minmax(0,1fr)_5.5rem] items-center gap-3 px-3.5 text-phone-body"
                >
                  <span aria-hidden="true" className="truncate text-[rgb(var(--text-primary))]">{label}</span>
                  <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-[rgb(var(--track))]">
                    {rate !== null && (
                      <span
                        className={`block h-full rounded-full ${rate < LOW_ATTENDANCE_THRESHOLD ? 'bg-[rgb(var(--crayon-gold))]' : 'bg-[rgb(var(--crayon-teal))]'}`}
                        style={{ width: `${rate}%` }}
                      />
                    )}
                  </span>
                  <span
                    aria-hidden="true"
                    className={
                      rate !== null
                        ? 'text-end font-semibold tabular-nums text-[rgb(var(--text-primary))]'
                        : 'text-end text-phone-subhead font-semibold text-[rgb(var(--state-warning-fg))]'
                    }
                  >
                    {rate !== null ? k('rate', { value: n(rate) }) : k('notTaken')}
                  </span>
                </li>
              )
            })}
          </GroupedList>
        </div>
      )}

      <div className="px-4 pb-4 pt-6">
        <SetupRow label={k('setup')} onPress={openAccountSheet} />
      </div>
    </MobilePageFrame>
  )
}
