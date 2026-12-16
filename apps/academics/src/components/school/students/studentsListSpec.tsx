/**
 * The Students list as a ListSpec (S8-02, P-2 board "Students"): one set of
 * fields for the phone card and the tablet and desktop table, so both show
 * the same words.
 *
 * - `student` is the card's title and the table's first column; `sub`
 *   ("Grade 1 A · DPPSW-267", a flag after it) is the card's meta and the
 *   second line of that cell, never a column of its own.
 * - Classrooms is priority 3: a tablet drops it, and so does
 *   Quick look. Attendance is priority 2: Quick look drops it. Student,
 *   Guardian (with the siblings at school under it) and Status stay
 *   beside Quick look.
 *
 * The phone reads one server-paged list without rates, classrooms or
 * families, so it passes none: the card then reads the grade and the number.
 */
import type { ListSpec, FieldSpec } from '@edforge/ui'
import { cn } from '@edforge/ui'
import type { StudentResponseDto } from '@aibrains/shared-types'
import { attendanceBand, fullName, statusGroup, type StudentCheck } from '../../../lib/school/students'
import type { ClassroomRef, StudentRateDetail } from './useStudentsData'
import { GuardianCell } from '../../students/cells/GuardianCell'
import { StudentStatusBadge } from './StudentStatusBadge'

type Translate = (key: string, values?: Record<string, unknown>) => string

export const BAND_FILL = {
  good: 'bg-[rgb(var(--tint))]',
  // Below the threshold is at risk, the same red as the Below 90% item (S3-01).
  low: 'bg-[rgb(var(--state-danger-fg))]',
  none: 'bg-transparent',
} as const

/** The URL keys the desktop list's filters take (`students-search.ts`). */
export const STUDENTS_FILTER_IDS = ['grade', 'check', 'status', 'group'] as const

export interface StudentsSpecContext {
  t: Translate
  gradeLabel: (code: string) => string
  /** Term-to-date attendance; with `showRate` false the list has no attendance column. */
  rates?: ReadonlyMap<string, number>
  rateDetails?: ReadonlyMap<string, StudentRateDetail>
  showRate?: boolean
  /** Classrooms by student, null while they load; left out on the phone. */
  classrooms?: ReadonlyMap<string, number> | null
  classroomsOf?: ReadonlyMap<string, ClassroomRef[]>
  siblingsOf?: (s: StudentResponseDto) => number
  checksOf?: (s: StudentResponseDto) => readonly StudentCheck[]
  readmitted?: (s: StudentResponseDto) => boolean
  /** The row's link: its quick look on tablet and desktop, the record on the phone. */
  rowHref: (s: StudentResponseDto) => string
  /** Who may add students sees "Add student" in the empty state. */
  addHref?: string
}

export function studentName(s: Pick<StudentResponseDto, 'fullName' | 'firstName' | 'lastName'>): string {
  return s.fullName || fullName(s)
}

function flagOf(s: StudentResponseDto, ctx: StudentsSpecContext): 'duplicate' | 'readmitted' | 'test' | null {
  const checks = ctx.checksOf?.(s) ?? []
  if (checks.includes('duplicate')) return ctx.readmitted?.(s) ? 'readmitted' : 'duplicate'
  return checks.includes('test') ? 'test' : null
}

/** "Grade 1 A · No. 0412": the first classroom this year, or the grade, then the student number. */
export function studentSubText(s: StudentResponseDto, ctx: Pick<StudentsSpecContext, 't' | 'gradeLabel' | 'classroomsOf'>): string {
  const room = ctx.classroomsOf?.get(s.studentId)?.[0]?.title
  return [room || ctx.gradeLabel(s.currentGradeLevel ?? ''), s.studentNumber ? ctx.t('studentsModule.phone.number', { number: s.studentNumber }) : ''].filter(Boolean).join(' · ')
}

export function studentsListSpec(ctx: StudentsSpecContext): ListSpec<StudentResponseDto> {
  const { t } = ctx
  const fields: FieldSpec<StudentResponseDto>[] = [
    {
      id: 'student',
      label: t('school.students.col.student'),
      value: (s) => studentName(s),
      text: (s) => studentName(s),
      card: 'title',
      priority: 1,
    },
    {
      id: 'sub',
      label: t('school.students.col.student'),
      value: (s) => {
        const flag = flagOf(s, ctx)
        return (
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate">{studentSubText(s, ctx)}</span>
            {flag && <span className="whitespace-nowrap font-semibold text-[rgb(var(--state-warning-fg))]">{t(`school.students.flag.${flag}`)}</span>}
          </span>
        )
      },
      text: (s) => studentSubText(s, ctx),
      card: 'meta',
      priority: 1,
    },
    {
      id: 'classrooms',
      label: t('school.students.col.classrooms'),
      value: (s) => {
        const rooms = ctx.classrooms === undefined ? undefined : ctx.classrooms === null ? null : ctx.classrooms.get(s.studentId) ?? 0
        if (rooms === undefined) return null
        if (rooms === null) return <span className="text-[rgb(var(--text-tertiary))]">…</span>
        if (rooms === 0) return <span className="text-[rgb(var(--text-tertiary))]">{statusGroup(s.status) === 'active' ? t('school.students.noClassroom') : '—'}</span>
        return <span className="text-[rgb(var(--text-primary))]">{t('school.students.classroomCount', { count: rooms })}</span>
      },
      card: 'none',
      priority: 3,
    },
    {
      id: 'guardian',
      label: t('school.students.col.guardian'),
      // The siblings at school as the guardian's second line (Round 4, Anchor 4): no family column of its own.
      value: (s) => {
        const n = ctx.siblingsOf?.(s) ?? 0
        return (
          <span className="flex flex-col items-start gap-0.5">
            <GuardianCell guardians={s.guardians} />
            {n > 0 && <span className="text-xs font-semibold text-[rgb(var(--tint-ink))]">{t('school.students.siblingCount', { count: n })}</span>}
          </span>
        )
      },
      card: 'none',
      priority: 1,
    },
    ...(ctx.showRate
      ? [
          {
            id: 'attendance',
            label: t('school.students.col.attendance'),
            value: (s: StudentResponseDto) => {
              const rate = ctx.rates?.get(s.studentId)
              const detail = ctx.rateDetails?.get(s.studentId)
              const band = attendanceBand(rate)
              if (rate === undefined) {
                return (
                  <span className="flex min-w-28 items-center justify-end gap-2">
                    <span className="text-xs font-medium text-[rgb(var(--text-tertiary))]">
                      {detail ? t('school.students.notMarkedYet') : '—'}
                    </span>
                  </span>
                )
              }
              return (
                <span className="flex min-w-28 flex-col items-end gap-0.5">
                  <span className="flex w-full items-center gap-2">
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]" aria-hidden="true">
                      <span className={cn('block h-full rounded-full', BAND_FILL[band])} style={{ width: `${Math.min(100, rate)}%` }} />
                    </span>
                    <b className={cn('w-10 text-right text-xs font-semibold tabular-nums', band === 'low' ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-secondary))]')}>
                      {`${Math.round(rate)}%`}
                    </b>
                  </span>
                  {detail?.coveragePct != null && (
                    <span className={cn('text-xs', detail.coveragePct < 100 ? 'text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-tertiary))]')}>
                      {detail.recordedDays != null && detail.expectedDays != null
                        ? t('school.students.coverageDays', { recorded: detail.recordedDays, expected: detail.expectedDays })
                        : t('school.students.coveragePct', { pct: Math.round(detail.coveragePct) })}
                    </span>
                  )}
                </span>
              )
            },
            card: 'none' as const,
            priority: 2 as const,
          },
        ]
      : []),
    {
      id: 'status',
      label: t('school.students.col.status'),
      value: (s) => <StudentStatusBadge group={statusGroup(s.status)} t={t} />,
      text: (s) => t(`school.students.status.${statusGroup(s.status)}`),
      card: 'none',
      priority: 1,
    },
  ]
  return {
    id: 'academics.students',
    fields,
    rowId: (s) => s.studentId,
    rowHref: ctx.rowHref,
    search: { server: false },
    quickLook: { width: 384 },
    empty: { title: t('school.students.emptyTitle'), ...(ctx.addHref ? { action: { label: t('school.students.addStudent'), href: ctx.addHref } } : {}) },
  }
}

/** The table's columns: every field but `sub`, which is the student cell's second line. */
export function tableFields(spec: ListSpec<StudentResponseDto>): FieldSpec<StudentResponseDto>[] {
  return spec.fields.filter((f) => f.id !== 'sub')
}
