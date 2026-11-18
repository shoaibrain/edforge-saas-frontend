/**
 * The Students tab (/students): one hero band (enrolled by band, here today,
 * what to check), then every student grouped by grade or by linked family.
 * Grade, check, group and status live in the URL; search is page state.
 *
 * Replaces the KPI band, the attention drawer and the legacy table, which
 * loaded one page of 50 and counted from it.
 */
import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronRight, Download, Search, Users } from 'lucide-react'
import { Button, Input, Select, cn } from '@edforge/ui'
import type { StudentResponseDto } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { isPrePrimary } from '../../../lib/school/policy'
import { downloadCsv } from '../../../lib/school/classrooms'
import {
  STATUS_FILTERS,
  STUDENT_CHECKS,
  attendanceBand,
  checkCounts,
  filterStudents,
  groupByFamily,
  groupByGrade,
  statusGroup,
  studentsToCsv,
  type StatusFilter,
  type StudentCheck,
  type StudentGroup,
} from '../../../lib/school/students'
import type { StudentsModuleSearch } from '../../../lib/school/students-search'
import { sortGradeCodes } from '../../../schemas/course.form'
import { UserAvatar } from '../../common/UserAvatar'
import { GuardianCell } from '../../students/cells/GuardianCell'
import { Flag, PulseBand, PulseSection, StackBar, type Tone } from '../Pulse'
import { gradeName } from '../curriculum/labels'
import { useStudentsData } from './useStudentsData'

const CHECK_TONE: Record<StudentCheck, Tone> = { low_attendance: 'red', no_classroom: 'orange', duplicate: 'gold', no_phone: 'gold', test: 'violet' }

const BAND_FILL = {
  good: 'bg-[rgb(var(--crayon-teal))]',
  low: 'bg-[rgb(var(--crayon-gold))]',
  bad: 'bg-[rgb(var(--crayon-red))]',
  none: 'bg-transparent',
} as const

const STATUS_BADGE = {
  active: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  pending: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  suspended: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
  left: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
} as const

function chip(on: boolean): string {
  return cn(
    'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm',
    on
      ? 'border-[rgb(var(--crayon-violet))] bg-[rgb(var(--crayon-violet-soft))] font-semibold text-[rgb(var(--crayon-violet-ink))]'
      : 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] font-medium text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]',
  )
}

function seg(on: boolean): string {
  return cn(
    'inline-flex h-8 items-center rounded-lg px-2.5 text-sm',
    on ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'font-medium text-[rgb(var(--text-secondary))]',
  )
}

const GO = 'text-sm font-semibold text-[rgb(var(--crayon-violet-ink))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] rounded'

export function StudentsTab() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const search = useSearch({ strict: false }) as StudentsModuleSearch
  const data = useStudentsData(schoolId)
  const { students, checksOf, rates, classrooms, familyOf } = data
  const [query, setQuery] = useState('')

  const status: StatusFilter = search.status ?? 'active_pending'
  const setSearch = useCallback(
    (patch: Partial<StudentsModuleSearch>) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true }),
    [navigate],
  )

  const filter = useMemo(() => ({ query, grade: search.grade ?? null, status, check: search.check ?? null }), [query, search.grade, status, search.check])
  const shown = useMemo(() => filterStudents(students, filter, checksOf), [students, filter, checksOf])
  const anyGrade = useMemo(() => filterStudents(students, filter, checksOf, 'grade'), [students, filter, checksOf])
  const inStatus = useMemo(() => filterStudents(students, { status }, checksOf), [students, status, checksOf])
  const groups: StudentGroup<StudentResponseDto>[] = useMemo(
    () => (search.group === 'family' ? groupByFamily(shown, familyOf) : groupByGrade(shown)),
    [shown, search.group, familyOf],
  )

  const active = useMemo(() => students.filter((s) => statusGroup(s.status) === 'active'), [students])
  const bands = useMemo(() => {
    const out = { pre: 0, primary: 0, lower: 0, upper: 0 }
    for (const s of active) {
      const n = Number(s.currentGradeLevel)
      if (isPrePrimary(s.currentGradeLevel)) out.pre++
      else if (n >= 1 && n <= 5) out.primary++
      else if (n >= 6 && n <= 8) out.lower++
      else if (n >= 9) out.upper++
    }
    return out
  }, [active])
  const bandText = t('school.students.hero.bands', { primary: bands.pre + bands.primary, lower: bands.lower, upper: bands.upper })
  const counts = checkCounts(students.filter((s) => statusGroup(s.status) === 'active' || statusGroup(s.status) === 'pending'), checksOf)
  if (data.lowAttendanceTotal !== null) counts.low_attendance = Math.max(counts.low_attendance, data.lowAttendanceTotal)
  const flags = STUDENT_CHECKS.filter((c) => counts[c] > 0)

  const gradeChips = useMemo(() => {
    const per = new Map<string, number>()
    for (const s of anyGrade) per.set(s.currentGradeLevel, (per.get(s.currentGradeLevel) ?? 0) + 1)
    return sortGradeCodes([...per.keys()]).map((g) => ({ grade: g, count: per.get(g) ?? 0 }))
  }, [anyGrade])

  const siblingsOf = useCallback(
    (s: StudentResponseDto) => {
      const f = familyOf.get(s.studentId)
      if (!f) return 0
      return students.filter((o) => o.studentId !== s.studentId && familyOf.get(o.studentId)?.familyId === f.familyId && statusGroup(o.status) !== 'left').length
    },
    [students, familyOf],
  )

  const filterOn = !!(query || search.grade || search.check || search.status)
  const showAll = () => {
    setQuery('')
    setSearch({ grade: undefined, check: undefined, status: undefined })
  }

  const exportShown = () =>
    downloadCsv(
      studentsToCsv(shown, rates, {
        headers: ['student', 'id', 'grade', 'status', 'guardian', 'relationship', 'attendance'].map((k) => t(`school.students.csv.${k}`)),
        status: (s) => t(`school.students.status.${statusGroup(s.status)}`),
        grade: (g) => gradeName(g, t),
        relationship: (r) => {
          const label = t(`school.students.relationship.${r}`)
          return label === `school.students.relationship.${r}` ? r : label
        },
      }),
      `students-${data.yearName ?? 'export'}.csv`,
    )

  const marks = data.todayMarks
  const notMarked = marks ? Math.max(0, marks.total - marks.marked) : 0

  return (
    <div className="flex flex-col gap-4">
      <PulseBand
        label={t('school.students.heroLabel')}
        head={
          <>
            {data.yearName && <span>{t('school.students.year', { year: data.yearName })}</span>}
            <span>· {t('school.students.gradeCount', { count: gradeChips.length })}</span>
            <span className="flex-1" />
          </>
        }
      >
        <PulseSection
          tone="violet"
          label={t('school.students.hero.enrolled')}
          value={data.loading.roster ? '…' : String(active.length)}
          unit={t('school.students.hero.enrolledUnit')}
          caption={bandText}
        >
          <StackBar
            label={bandText}
            parts={[
              { value: bands.pre + bands.primary, tone: 'done' },
              { value: bands.lower, tone: 'part' },
              { value: bands.upper, tone: 'rest' },
            ]}
          />
        </PulseSection>
        <PulseSection
          tone="teal"
          label={t('school.students.hero.today')}
          value={marks ? String(marks.present) : '—'}
          unit={marks ? t('school.students.hero.todayUnit', { count: marks.absentOrLate }) : t('school.students.hero.noMarks')}
          caption={marks ? t('school.students.hero.notMarked', { n: notMarked, total: marks.total }) : undefined}
          action={
            <button type="button" className={GO} onClick={() => navigate({ to: '/classrooms', search: { tab: 'attendance' } as never })}>
              {t('school.students.hero.openAttendance')}
            </button>
          }
        >
          {marks && (
            <StackBar
              label={t('school.students.hero.todayBar', { marked: marks.marked, total: marks.total })}
              parts={[
                { value: marks.marked, tone: 'done' },
                { value: notMarked, tone: 'rest' },
              ]}
            />
          )}
        </PulseSection>
        <PulseSection tone="orange" label={t('school.students.hero.toCheck')} caption={flags.length ? t('school.students.hero.pickFlag') : t('school.students.hero.nothingToCheck')}>
          {flags.length > 0 && (
            <div role="group" aria-label={t('school.students.hero.checkFlags')} className="flex flex-wrap gap-2">
              {flags.map((c) => (
                <Flag key={c} tone={CHECK_TONE[c]} count={counts[c]} label={t(`school.students.check.${c}`)} pressed={search.check === c} onClick={() => setSearch({ check: search.check === c ? undefined : c })} />
              ))}
            </div>
          )}
        </PulseSection>
      </PulseBand>

      <div className="flex flex-wrap items-center gap-2.5">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('school.students.searchPlaceholder')}
          aria-label={t('school.students.searchLabel')}
          prefix={<Search className="h-4 w-4" aria-hidden="true" />}
          className="w-80"
        />
        <Select
          value={status}
          onChange={(v) => v && setSearch({ status: v === 'active_pending' ? undefined : (v as StudentsModuleSearch['status']) })}
          aria-label={t('school.students.statusLabel')}
          options={STATUS_FILTERS.map((value) => ({ value, label: t(`school.students.status.${value}`) }))}
          className="w-48"
        />
        <span className="flex-1" />
        <div role="group" aria-label={t('school.students.groupLabel')} className="inline-flex gap-0.5 rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
          <button type="button" aria-pressed={search.group !== 'family'} onClick={() => setSearch({ group: undefined })} className={seg(search.group !== 'family')}>
            {t('school.students.byGrade')}
          </button>
          <button type="button" aria-pressed={search.group === 'family'} onClick={() => setSearch({ group: 'family' })} className={seg(search.group === 'family')}>
            {t('school.students.byFamily')}
          </button>
        </div>
        <Button variant="outline" onClick={exportShown} disabled={shown.length === 0}>
          <Download className="h-4 w-4" aria-hidden="true" />
          {t('school.students.export')}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {gradeChips.length > 1 && (
          <div role="group" aria-label={t('school.students.gradeFilter')} className="flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={!search.grade} onClick={() => setSearch({ grade: undefined })} className={chip(!search.grade)}>
              {t('school.students.allGrades')} <b className="font-semibold tabular-nums">{anyGrade.length}</b>
            </button>
            {gradeChips.map((c) => (
              <button key={c.grade} type="button" aria-pressed={search.grade === c.grade} onClick={() => setSearch({ grade: search.grade === c.grade ? undefined : c.grade })} className={chip(search.grade === c.grade)}>
                {gradeName(c.grade, t)} <b className="font-semibold tabular-nums">{c.count}</b>
              </button>
            ))}
          </div>
        )}
        <span className="flex-1" />
        <span className="text-sm text-[rgb(var(--text-secondary))]" aria-live="polite">
          {filterOn ? t('school.students.showingSome', { shown: shown.length, total: inStatus.length }) : t('school.students.showingAll', { count: shown.length })}
        </span>
        {filterOn && (
          <Button variant="ghost" size="sm" onClick={showAll}>
            {t('school.students.showAll')}
          </Button>
        )}
      </div>

      {students.length > 0 && <ColourKey t={t} />}

      {data.loading.roster && students.length === 0 ? (
        <div className="h-96 animate-pulse rounded-2xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
      ) : students.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.5)] px-6 py-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]" aria-hidden="true">
            <Users className="h-6 w-6" />
          </span>
          <p className="font-semibold text-[rgb(var(--text-primary))]">{t('school.students.emptyTitle')}</p>
          <p className="max-w-md text-sm text-[rgb(var(--text-secondary))]">{t('school.students.emptyBody')}</p>
        </div>
      ) : shown.length === 0 ? (
        <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('school.students.noMatch')}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
          <table className="w-full min-w-max border-collapse text-sm" aria-label={t('school.students.listLabel')}>
            <thead>
              <tr className="bg-[rgb(var(--background-primary))] text-left text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
                <th scope="col" className="px-4 py-2.5">{t('school.students.col.student')}</th>
                <th scope="col" className="px-3 py-2.5">{t('school.students.col.classrooms')}</th>
                <th scope="col" className="px-3 py-2.5">{t('school.students.col.guardian')}</th>
                <th scope="col" className="px-3 py-2.5">{t('school.students.col.family')}</th>
                <th scope="col" className="px-3 py-2.5">{t('school.students.col.attendance')}</th>
                <th scope="col" className="px-3 py-2.5">{t('school.students.col.status')}</th>
                <th scope="col" className="px-3 py-2.5"><span className="sr-only">{t('school.students.col.open')}</span></th>
              </tr>
            </thead>
            {groups.map((g) => (
              <tbody key={g.key}>
                <tr className="border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--crayon-violet-soft)/0.3)]">
                  <th scope="rowgroup" colSpan={7} className="px-4 py-2 text-left text-sm font-semibold text-[rgb(var(--text-primary))]">
                    {g.kind === 'grade' ? gradeName(g.key, t) : g.label ?? t('school.students.notLinked')}{' '}
                    <span className="font-medium text-[rgb(var(--text-tertiary))]">· {t('school.students.studentCount', { count: g.students.length })}</span>
                  </th>
                </tr>
                {g.students.map((s) => (
                  <Row key={s.studentId} s={s} t={t} checks={checksOf(s)} rate={rates.get(s.studentId)} rooms={classrooms ? classrooms.get(s.studentId) ?? 0 : null} siblings={siblingsOf(s)} readmitted={data.duplicates.get(s.studentId)?.readmitted ?? false} />
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}
    </div>
  )
}

type Translate = (key: string, values?: Record<string, unknown>) => string

function Row({ s, t, checks, rate, rooms, siblings, readmitted }: { s: StudentResponseDto; t: Translate; checks: readonly StudentCheck[]; rate: number | undefined; rooms: number | null; siblings: number; readmitted: boolean }) {
  const group = statusGroup(s.status)
  const band = attendanceBand(rate)
  const flag = checks.includes('duplicate') ? (readmitted ? 'readmitted' : 'duplicate') : checks.includes('test') ? 'test' : null
  const name = s.fullName || `${s.firstName} ${s.lastName}`
  return (
    <tr className="border-t border-[rgb(var(--border-secondary))] hover:bg-[rgb(var(--background-primary))]">
      <td className="px-4 py-2.5">
        <span className="flex min-w-0 items-center gap-3">
          <UserAvatar userId={s.studentId} userName={name} role="student" size="sm" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-semibold text-[rgb(var(--text-primary))]">
              {name}
              {flag && <span className="ml-2 text-xs font-semibold text-[rgb(var(--state-warning-fg))]">{t(`school.students.flag.${flag}`)}</span>}
            </span>
            {s.studentNumber && <span className="truncate font-mono text-xs text-[rgb(var(--text-tertiary))]">{s.studentNumber}</span>}
          </span>
        </span>
      </td>
      <td className="px-3 py-2.5">
        {rooms === null ? (
          <span className="text-[rgb(var(--text-tertiary))]">…</span>
        ) : rooms === 0 ? (
          <span className="text-[rgb(var(--text-tertiary))]">{group === 'active' ? t('school.students.noClassroom') : '—'}</span>
        ) : (
          <span className="text-[rgb(var(--text-primary))]">{t('school.students.classroomCount', { count: rooms })}</span>
        )}
      </td>
      <td className="px-3 py-2.5"><GuardianCell guardians={s.guardians} /></td>
      <td className="px-3 py-2.5">
        {siblings > 0 && (
          <span className="inline-flex h-6 items-center rounded-full bg-[rgb(var(--crayon-blue-soft))] px-2.5 text-xs font-bold text-[rgb(var(--crayon-blue-ink))]">
            {t('school.students.siblingCount', { count: siblings })}
          </span>
        )}
      </td>
      <td className="px-3 py-2.5">
        <span className="flex min-w-28 items-center gap-2">
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]" aria-hidden="true">
            <span className={cn('block h-full rounded-full', BAND_FILL[band])} style={{ width: `${rate === undefined ? 0 : Math.min(100, rate)}%` }} />
          </span>
          <b className="w-10 text-right text-xs font-semibold tabular-nums text-[rgb(var(--text-secondary))]">{rate === undefined ? '—' : `${Math.round(rate)}%`}</b>
        </span>
      </td>
      <td className="px-3 py-2.5">
        <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', STATUS_BADGE[group])}>{t(`school.students.status.${group}`)}</span>
      </td>
      <td className="px-3 py-2.5 text-right">
        <Link
          to="/students/$studentId"
          params={{ studentId: s.studentId }}
          search={{ tab: undefined }}
          aria-label={t('school.students.openFor', { name })}
          className="inline-grid h-8 w-8 place-items-center rounded-lg text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </td>
    </tr>
  )
}

function ColourKey({ t }: { t: Translate }) {
  const k = 'font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
  return (
    <div role="group" aria-label={t('school.key.label')} className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[rgb(var(--text-secondary))]">
      <span className="flex flex-wrap items-center gap-2.5">
        <span className={k}>{t('school.students.col.attendance')}</span>
        {(['good', 'low', 'bad'] as const).map((b) => (
          <span key={b} className="inline-flex items-center gap-1.5">
            <i className={cn('block h-1.5 w-4 rounded-full', BAND_FILL[b])} aria-hidden="true" />
            {t(`school.students.band.${b}`)}
          </span>
        ))}
      </span>
      <span className="flex flex-wrap items-center gap-1.5">
        <span className={k}>{t('school.students.col.status')}</span>
        {(['active', 'pending', 'left'] as const).map((g) => (
          <span key={g} className={cn('inline-flex h-6 items-center rounded-md px-2 font-semibold', STATUS_BADGE[g])}>{t(`school.students.status.${g}`)}</span>
        ))}
      </span>
    </div>
  )
}
