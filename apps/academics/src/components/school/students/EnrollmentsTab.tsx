/**
 * The Enrollments tab (/students?tab=enrollments): every movement in and out
 * of the school this year. A stage strip (pending, enrolled, left, finished,
 * no-show) filters the table; Enrolled is the server's count for the year,
 * as everywhere else. Each row says what happened, when (BS first),
 * how the student joined, and the next step. Year and stage live in the URL.
 * A leaver given a transfer certificate shows its number and issue date.
 *
 * Replaces Enrollment records, which sorted grades as text, showed an
 * unlabeled year bar and called every row "Enrolled · New".
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { Search } from 'lucide-react'
import { Button, Input, Select, cn, ConfirmSheet, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@edforge/ui'
import { useResourcePermissions } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import type { StudentResponseDto } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { longDate } from '../../../lib/school-date'
import { useAcademicYears } from '../../../hooks/useSchool'
import { flattenEnrollmentPages, useEnrollmentSummary, useEnrollments } from '../../../hooks/useEnrollments'
import { useDeleteStudent } from '../../../hooks/useStudents'
import { STAGES, dayOfYear, exitReason, joinedAs, sortForStage, stageCounts, stageDate, stageOf, type Joined, type Stage } from '../../../lib/school/enrollments'
import { looksLikeTest, normalizeName, statusGroup } from '../../../lib/school/students'
import type { StudentsModuleSearch } from '../../../lib/school/students-search'
import { sortGradeCodes } from '../../../schemas/course.form'
import type { EnrollmentResponseDto } from '../../../services/academics.service'
import type { EnrollmentTransferCertificate } from '../../../types/wave1'
import { UserAvatar } from '../../common/UserAvatar'
import { YearChip } from '../YearChip'
import { gradeName } from '../curriculum/labels'
import { useStudentsData } from './useStudentsData'

type Translate = (key: string, values?: Record<string, unknown>) => string

const DOT: Record<Stage, string> = {
  pending: 'bg-[rgb(var(--state-warning-fg))]',
  enrolled: 'bg-[rgb(var(--tint))]',
  left: 'bg-[rgb(var(--state-warning-fg))]',
  finished: 'bg-[rgb(var(--tint))]',
  noshow: 'bg-[rgb(var(--text-tertiary))]',
}

const JOINED: readonly Joined[] = ['new', 'returning', 'transfer_in']

interface Row {
  key: string
  studentId: string
  name: string
  number: string | null
  grade: string
  stage: Stage
  what: string
  date: string | null
  joined: Joined | null
  test: boolean
  noClassroom: boolean
  certificate: { number: string; issued: string | null } | null
}

export function EnrollmentsTab() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const search = useSearch({ strict: false }) as StudentsModuleSearch
  const perms = useResourcePermissions('students')
  const calendarSystem = getSchoolContext().resolvedSettings?.calendarSystem ?? 'gregorian'
  const data = useStudentsData(schoolId)
  const remove = useDeleteStudent()
  const [query, setQuery] = useState('')
  const [grade, setGrade] = useState<string | null>(null)
  const [joined, setJoined] = useState<Joined | null>(null)
  const [removing, setRemoving] = useState<Row | null>(null)

  const setSearch = useCallback(
    (patch: Partial<StudentsModuleSearch>) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true }),
    [navigate],
  )

  const yearsQuery = useAcademicYears(schoolId)
  const years = useMemo(
    () => [...(yearsQuery.data ?? [])].sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? '')).map((y) => ({ yearId: y.yearId, name: y.name, isCurrent: !!y.isCurrent, startDate: y.startDate, endDate: y.endDate })),
    [yearsQuery.data],
  )
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years.at(0) ?? null
  const yearId = year?.yearId ?? ''
  const isCurrent = !!year?.isCurrent

  const list = useEnrollments({ schoolId, yearId, limit: 200, enabled: !!yearId })
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = list
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])
  const enrollments = useMemo(() => flattenEnrollmentPages(list.data) as EnrollmentResponseDto[], [list.data])
  const loading = list.isLoading || !!hasNextPage || data.loading.roster

  const byId = useMemo(() => new Map(data.students.map((s) => [s.studentId, s])), [data.students])
  const pendingStudents = useMemo(() => (isCurrent ? data.students.filter((s) => statusGroup(s.status) === 'pending') : []), [data.students, isCurrent])
  const counts = stageCounts(enrollments, pendingStudents.length)
  const summary = useEnrollmentSummary({ schoolId, yearId })
  const stageValue = (s: Stage): string => {
    if (s !== 'enrolled') return loading ? '…' : String(counts[s])
    if (summary.data) return String(summary.data.totalEnrolled)
    return summary.isLoading ? '…' : '—'
  }
  const stage: Stage = search.stage ?? (counts.pending > 0 ? 'pending' : 'enrolled')

  const rows = useMemo<Row[]>(() => {
    if (stage === 'pending') {
      return pendingStudents.map((s: StudentResponseDto) => ({
        key: s.studentId,
        studentId: s.studentId,
        name: s.fullName || `${s.firstName} ${s.lastName}`,
        number: s.studentNumber ?? null,
        grade: s.currentGradeLevel,
        stage: 'pending' as const,
        what: t('school.students.enrollments.what.pending'),
        date: s.createdAt ?? null,
        joined: null,
        test: looksLikeTest(s),
        noClassroom: false,
        certificate: null,
      }))
    }
    return sortForStage(enrollments.filter((e) => stageOf(e) === stage)).map((e) => {
      const s = byId.get(e.studentId)
      const reason = exitReason(e)
      const st = stageOf(e)
      const tc = e as EnrollmentResponseDto & EnrollmentTransferCertificate
      const what = st === 'enrolled' ? t('school.students.enrollments.what.enrolled') : st === 'finished' ? t('school.students.enrollments.what.finished') : st === 'noshow' ? t('school.students.enrollments.what.noshow') : reason ? t(`school.students.enrollments.reason.${reason}`) : t('school.students.enrollments.what.left')
      return {
        key: e.enrollmentId,
        studentId: e.studentId,
        name: e.studentName || (s ? s.fullName || `${s.firstName} ${s.lastName}` : t('school.students.enrollments.unknownStudent')),
        number: s?.studentNumber ?? null,
        grade: e.gradeLevel,
        stage: st,
        what,
        date: stageDate(e),
        joined: joinedAs(e),
        test: s ? looksLikeTest(s) : false,
        noClassroom: st === 'enrolled' && isCurrent && !!data.classrooms && (data.classrooms.get(e.studentId) ?? 0) === 0,
        certificate: tc.transferCertificateNumber ? { number: tc.transferCertificateNumber, issued: tc.transferCertificateIssueDate ?? null } : null,
      }
    })
  }, [stage, pendingStudents, enrollments, byId, t, isCurrent, data.classrooms])

  const shown = rows.filter((r) => {
    if (grade && r.grade !== grade) return false
    if (joined && r.joined !== joined) return false
    if (query) {
      const q = normalizeName(query)
      if (!normalizeName(`${r.name} ${r.number ?? ''}`).includes(q)) return false
    }
    return true
  })
  const grades = sortGradeCodes(rows.map((r) => r.grade))
  const day = year && isCurrent ? dayOfYear(year.startDate, year.endDate, data.today) : null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        {year && <YearChip years={years} value={year.yearId} onChange={(id) => setSearch({ year: id, stage: undefined })} />}
        {year?.startDate && year.endDate && (
          <span className="text-sm text-[rgb(var(--text-secondary))]">
            {t('school.students.enrollments.span', { from: longDate(year.startDate, calendarSystem), to: longDate(year.endDate, calendarSystem) })}
            {day && <> · {t('school.students.enrollments.day', { day: day.day, total: day.total })}</>}
          </span>
        )}
      </div>

      <div role="group" aria-label={t('school.students.enrollments.stages')} className="grid grid-cols-2 overflow-hidden rounded-2xl bg-[rgb(var(--background-primary))] sm:grid-cols-3 lg:grid-cols-5">
        {STAGES.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={stage === s}
            onClick={() => setSearch({ stage: s })}
            className={cn(
              'flex flex-col gap-1.5 border-l border-[rgb(var(--border-secondary))] px-5 py-4 text-left first:border-l-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--border-focus))]',
              stage === s && 'bg-[rgb(var(--background-secondary))] shadow-[inset_0_-3px_0_rgb(var(--tint))]',
            )}
          >
            <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
              <i className={cn('block h-2 w-2 rounded-full', DOT[s])} aria-hidden="true" />
              {t(`school.students.enrollments.stage.${s}`)}
            </span>
            <b className="text-3xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{stageValue(s)}</b>
            <span className="text-sm text-[rgb(var(--text-secondary))]">{t(`school.students.enrollments.stageCap.${s}`)}</span>
          </button>
        ))}
      </div>

      {stage === 'pending' && counts.pending > 0 && (
        <p role="note" className="rounded-xl bg-[rgb(var(--state-warning-bg))] px-4 py-2.5 text-sm text-[rgb(var(--state-warning-fg))]">
          <b>{t('school.students.enrollments.pendingTitle')}</b> {t('school.students.enrollments.pendingBody')}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('school.students.enrollments.searchPlaceholder')} aria-label={t('school.students.enrollments.searchLabel')} prefix={<Search className="h-4 w-4" aria-hidden="true" />} className="w-72" />
        <Select value={grade ?? ''} onChange={(v) => setGrade(v || null)} clearable placeholder={t('school.students.allGrades')} aria-label={t('school.students.gradeFilter')} options={grades.map((g) => ({ value: g, label: gradeName(g, t) }))} className="w-40" />
        {stage !== 'pending' && (
          <Select value={joined ?? ''} onChange={(v) => setJoined((v as Joined) || null)} clearable placeholder={t('school.students.enrollments.anyWay')} aria-label={t('school.students.enrollments.joinedLabel')} options={JOINED.map((j) => ({ value: j, label: t(`school.students.enrollments.joined.${j}`) }))} className="w-44" />
        )}
        <span className="flex-1" />
        <span className="text-sm text-[rgb(var(--text-secondary))]" aria-live="polite">{t('school.students.enrollments.showing', { shown: shown.length, total: rows.length })}</span>
      </div>

      {loading && rows.length === 0 ? (
        <div className="h-72 animate-pulse rounded-2xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
      ) : shown.length === 0 ? (
        <p className="rounded-xl bg-[rgb(var(--background-secondary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t(`school.students.enrollments.empty.${stage}`)}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
          <Table className="w-full border-collapse text-sm" aria-label={t(`school.students.enrollments.stage.${stage}`)}>
            <TableHeader>
              <TableRow className="bg-[rgb(var(--background-primary))] text-left text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
                <TableHead scope="col" className="px-4 py-2.5">{t('school.students.col.student')}</TableHead>
                <TableHead scope="col" className="px-3 py-2.5">{t('school.students.csv.grade')}</TableHead>
                <TableHead scope="col" className="px-3 py-2.5">{t('school.students.enrollments.col.what')}</TableHead>
                <TableHead scope="col" className="px-3 py-2.5">{t('school.students.enrollments.col.date')}</TableHead>
                <TableHead scope="col" className="px-3 py-2.5">{t('school.students.enrollments.col.joined')}</TableHead>
                <TableHead scope="col" className="px-3 py-2.5"><span className="sr-only">{t('school.students.enrollments.col.next')}</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((r) => (
                <TableRow key={r.key} className="border-t border-[rgb(var(--border-secondary))] hover:bg-[rgb(var(--background-primary))]">
                  <TableCell className="px-4 py-2.5">
                    <span className="flex items-center gap-3">
                      <UserAvatar userId={r.studentId} userName={r.name} role="student" size="sm" />
                      <span className="flex min-w-0 flex-col">
                        <b className="truncate font-semibold text-[rgb(var(--text-primary))]">{r.name}</b>
                        {r.number && <span className="font-mono text-xs text-[rgb(var(--text-tertiary))]">{r.number}</span>}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="px-3 py-2.5">
                    <span className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--tint-soft))] px-2 text-xs font-semibold text-[rgb(var(--tint-ink))]">{gradeName(r.grade, t)}</span>
                  </TableCell>
                  <TableCell className="px-3 py-2.5">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[rgb(var(--text-primary))]">
                      <i className={cn('block h-2 w-2 rounded-full', DOT[r.stage])} aria-hidden="true" />
                      {r.what}
                      {r.test && <span className="text-xs font-semibold text-[rgb(var(--state-warning-fg))]">· {t('school.students.flag.test')}</span>}
                      {r.noClassroom && <span className="text-xs text-[rgb(var(--text-tertiary))]">· {t('school.students.noClassroom')}</span>}
                    </span>
                    {r.certificate && (
                      <span className="mt-0.5 block text-xs text-[rgb(var(--text-secondary))]">
                        {r.certificate.issued
                          ? t('school.students.enrollments.certificate', { number: r.certificate.number, date: longDate(r.certificate.issued, calendarSystem) })
                          : t('school.students.enrollments.certificateNoDate', { number: r.certificate.number })}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="px-3 py-2.5 tabular-nums">
                    {r.date ? (
                      <span className="flex flex-col">
                        <span className="text-[rgb(var(--text-primary))]">{longDate(r.date, calendarSystem)}</span>
                        {calendarSystem === 'bikram_sambat' && <span className="text-xs text-[rgb(var(--text-tertiary))]">{longDate(r.date, 'gregorian')}</span>}
                      </span>
                    ) : (
                      <span className="text-[rgb(var(--text-tertiary))]">—</span>
                    )}
                  </TableCell>
                  <TableCell className="px-3 py-2.5 text-[rgb(var(--text-secondary))]">{r.joined ? t(`school.students.enrollments.joined.${r.joined}`) : '—'}</TableCell>
                  <TableCell className="px-3 py-2.5 text-right">
                    <NextStep row={r} t={t} canEdit={perms.edit} canRemove={perms.delete} onRemove={() => setRemoving(r)} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {removing && (
        <ConfirmSheet
          open
          tone="danger"
          title={t('school.students.enrollments.removeTitle', { name: removing.name })}
          body={t('school.students.enrollments.removeBody')}
          confirmLabel={t('school.students.enrollments.remove')}
          cancelLabel={t('school.students.leave.cancel')}
          busy={remove.isPending}
          onCancel={() => setRemoving(null)}
          onConfirm={async () => {
            await remove.mutateAsync(removing.studentId)
            setRemoving(null)
          }}
        />
      )}
    </div>
  )
}

const ACTION = 'inline-flex h-8 items-center rounded-lg px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'

function NextStep({ row, t, canEdit, canRemove, onRemove }: { row: Row; t: Translate; canEdit: boolean; canRemove: boolean; onRemove: () => void }) {
  if (row.stage === 'pending') {
    return (
      <span className="flex flex-wrap justify-end gap-1.5">
        {row.test && canRemove && (
          <Button variant="ghost" size="sm" onClick={onRemove}>{t('school.students.enrollments.remove')}</Button>
        )}
        {canEdit && (
          <Link to="/students/new" search={{ finish: row.studentId } as never} className={cn(ACTION, 'bg-[rgb(var(--tint))] text-[rgb(var(--action-primary-fg))]')}>
            {t('school.students.enrollments.finish')}
          </Link>
        )}
      </span>
    )
  }
  if (row.noClassroom) {
    return (
      <Link to="/classrooms" search={{ grade: row.grade } as never} className={cn(ACTION, 'border border-[rgb(var(--border-primary)/0.5)] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]')}>
        {t('school.students.putInClassroom')}
      </Link>
    )
  }
  return null
}
