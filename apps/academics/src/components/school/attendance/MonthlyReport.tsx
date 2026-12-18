/**
 * The monthly attendance report (/classrooms?tab=attendance&mode=report, its own
 * page since S10-01, opened from the Academics overview): pick the year
 * and a month of the school's own calendar (BS for a Bikram Sambat school),
 * check its school days, read the grades and students, and download it.
 *
 * Figures come from GET /academics/attendance/monthly-report. The download asks
 * the same route for `format=auto`, so the platform picks the reporting
 * template by archetype and nothing here names a reporting body.
 */
import { useMemo, useState } from 'react'
import { isCode } from '@edforge/api-client/errors'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Download, Search } from 'lucide-react'
import { Button, CalendarGrid, Input, SegmentedControl, Select, cn } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { longDate } from '../../../lib/school-date'
import { getCalendarDays, getMonthlyAttendanceReport, parseApiError } from '../../../services/academics.service'
import { ReportIncomplete } from './ReportIncomplete'
import { NOT_READY_CODES, downloadMonthlyReport } from './report-download'
import { BS_MONTH_NAMES_EN as BS_MONTH_NAMES, adToBS, type CalendarCell } from '@edforge/date-utils'
import { sortGradeCodes } from '../../../schemas/course.form'
import { fallbackWeekend } from '../../../lib/progress'
import { monthsOfYear, monthState, type SchoolMonth } from '../../../lib/school/calendar'
import { gradesLabel } from '../../../lib/school/classrooms'
import { groupByGrade, monthDays, rowRate, type ReportRow, type ReportSort } from '../../../lib/school/monthly-report'
import { YearChip } from '../YearChip'
import { useYearLabel } from '../../../hooks/useYearLabel'

export interface YearInfo {
  yearId: string
  name: string
  isCurrent: boolean
  startDate?: string
  endDate?: string
}

interface ReportSearch {
  month?: string
  rview?: 'students'
}

const COLS = 'grid grid-cols-[minmax(200px,2fr)_90px_90px_90px_90px_100px] items-center gap-3'

export function MonthlyReport({
  schoolId,
  years,
  year,
  today,
  calendarSystem,
  onYear,
  onBack,
}: {
  schoolId: string
  years: YearInfo[]
  year: YearInfo
  today: string
  calendarSystem: string
  onYear: (yearId: string) => void
  onBack: () => void
}) {
  const { t } = useAcademicsI18n()
  const yearLabel = useYearLabel()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as ReportSearch
  const setSearch = (patch: Partial<ReportSearch>) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true })
  const [sort, setSort] = useState<ReportSort>('grade')
  const [query, setQuery] = useState('')
  const [grade, setGrade] = useState<string | null>(null)
  const weekend = fallbackWeekend(calendarSystem)

  const bs = calendarSystem === 'bikram_sambat'
  const months = useMemo<SchoolMonth[]>(() => (year.startDate && year.endDate ? monthsOfYear(year.startDate.slice(0, 10), year.endDate.slice(0, 10), calendarSystem) : []), [year, calendarSystem])
  const available = months.filter((m) => monthState(m, today) !== 'future')
  const fallback = available.find((m) => monthState(m, today) === 'current') ?? available[available.length - 1] ?? null
  const month = months.find((m) => m.key === search.month && monthState(m, today) !== 'future') ?? fallback
  const span = (m: SchoolMonth) => `${longDate(m.start, calendarSystem)} – ${longDate(m.end, calendarSystem)}`
  const monthName = (m: SchoolMonth) =>
    bs ? `${BS_MONTH_NAMES[m.month - 1]} ${m.year}` : new Date(`${m.start}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })

  const report = useQuery({
    queryKey: ['attendance', 'monthly-report', schoolId, year.yearId, month?.key],
    queryFn: () => getMonthlyAttendanceReport(schoolId, year.yearId, month?.key ?? ''),
    enabled: !!schoolId && !!month,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
  })
  const calendar = useQuery({
    queryKey: ['calendar-dates', schoolId, 'range', month?.start, month?.end],
    queryFn: () => getCalendarDays(schoolId, month?.start ?? '', month?.end ?? ''),
    enabled: !!schoolId && !!month,
    staleTime: 10 * 60 * 1000,
    retry: false,
  })
  const calMap = useMemo(() => new Map((calendar.data ?? []).map((d) => [d.date.slice(0, 10), d.isInstructionalDay])), [calendar.data])
  const days = useMemo(() => (month ? monthDays(month.start, month.end, calMap, weekend) : []), [month, calMap, weekend])
  // The server's count is the one the report uses; the calendar grid is only the picture of it.
  const schoolDays = report.data?.schoolDays ?? days.filter((d) => d.school).length
  const notReady = isCode(report.error, ...NOT_READY_CODES)

  const rows = (report.data?.rows ?? []) as ReportRow[]
  const { grades, all } = groupByGrade(rows, sortGradeCodes, sort)
  const withStudents = search.rview === 'students'
  const q = query.trim().toLowerCase()
  const shownGrades = grades
    .filter((g) => !grade || g.grade === grade)
    .map((g) => ({ ...g, shownRows: g.rows.filter((r) => !q || (r.studentName ?? '').toLowerCase().includes(q) || r.studentId.toLowerCase().includes(q)) }))
    .filter((g) => !q || g.shownRows.length > 0)
  const firstWeekday = days.length ? new Date(`${days[0].day}T00:00:00Z`).getUTCDay() : 0
  // Whole weeks for the heat grid: the days before the first of the month are dimmed fillers.
  const gridCells = useMemo<CalendarCell[]>(() => {
    if (!days.length) return []
    const iso = (d: Date) => d.toISOString().slice(0, 10)
    const first = new Date(`${days[0].day}T00:00:00Z`)
    const lead = Array.from({ length: firstWeekday }, (_, i) => {
      const ad = iso(new Date(first.getTime() - (firstWeekday - i) * 86400000))
      return { ad, bs: adToBS(ad) ?? { year: 0, month: 0, day: 0 }, inMonth: false, weekday: i }
    })
    const body = days.map((d) => ({
      ad: d.day,
      bs: adToBS(d.day) ?? { year: 0, month: 0, day: 0 },
      inMonth: true,
      weekday: new Date(`${d.day}T00:00:00Z`).getUTCDay(),
    }))
    return [...lead, ...body]
  }, [days, firstWeekday])
  const schoolByDay = new Map(days.map((d) => [d.day, d.school]))

  const [downloading, setDownloading] = useState(false)
  const download = async () => {
    if (!month || !report.data) return
    setDownloading(true)
    await downloadMonthlyReport(schoolId, year.yearId, month.key, t)
    setDownloading(false)
  }

  const fmt = (n: number) => n.toLocaleString('en-US')
  const rate = (v: number | null) => (v === null ? '—' : `${v}%`)

  const wholeMonthCount = (list: readonly ReportRow[]) => (schoolDays > 0 ? list.filter((r) => r.schoolDays === schoolDays).length : 0)
  const allWholeMonth = wholeMonthCount(rows)

  return (
    <div className="flex flex-col gap-4">
      <button type="button" onClick={onBack} className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t('school.report.back')}
      </button>
      <div>
        <h1 className="text-xl font-bold text-[rgb(var(--text-primary))]">{t('school.report.title')}</h1>
        <p className="text-sm text-[rgb(var(--text-secondary))]">{t('school.report.intro')}</p>
      </div>

      <section aria-label={t('school.report.monthPicker')} className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5">
        <div className="flex flex-wrap items-center gap-3">
          <YearChip years={years} value={year.yearId} onChange={(id) => { setSearch({ month: undefined }); onYear(id) }} />
          {!year.isCurrent && <span className="text-sm text-[rgb(var(--text-secondary))]">{t('school.report.closedYear', { year: yearLabel(year) })}</span>}
        </div>
        <div role="group" aria-label={t('school.report.month')} className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
          {months.map((m) => {
            const state = monthState(m, today)
            const on = month?.key === m.key
            return (
              <button
                key={m.key}
                type="button"
                aria-pressed={on}
                disabled={state === 'future'}
                onClick={() => setSearch({ month: m.key === fallback?.key ? undefined : m.key })}
                className={cn(
                  'flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2.5 text-left text-sm disabled:opacity-50',
                  on ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))]' : 'border-[rgb(var(--border-primary)/0.4)] hover:bg-[rgb(var(--background-tertiary))]',
                )}
              >
                <b className="font-semibold text-[rgb(var(--text-primary))]">{monthName(m)}</b>
                {calendarSystem === 'bikram_sambat' && <span className="text-xs text-[rgb(var(--text-secondary))]">{span(m)}</span>}
                <span className="text-xs text-[rgb(var(--text-tertiary))]">{t(`school.report.state.${state}`)}</span>
              </button>
            )
          })}
        </div>
      </section>

      {month && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)] xl:items-start">
          <div className="flex min-w-0 flex-col gap-4">
            <section aria-labelledby="report-check" className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5">
              <h3 id="report-check" className="text-base font-bold text-[rgb(var(--text-primary))]">{t('school.report.check')}</h3>
              <p className="text-sm text-[rgb(var(--text-secondary))]">{t('school.report.checkBody', { count: schoolDays, month: monthName(month) })}</p>
              <div className="grid grid-cols-7 gap-1 text-center text-xs" aria-hidden="true">
                {['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => (
                  <span key={d} className="font-semibold text-[rgb(var(--text-tertiary))]">{t(`school.report.dow.${d}`)}</span>
                ))}
              </div>
              <CalendarGrid
                days={gridCells}
                density="heat"
                numeral="ad"
                label={t('school.report.calendarAria', { month: monthName(month) })}
                daysOff={[]}
                heat={(c) => (c.inMonth && schoolByDay.get(c.ad) ? 'present' : undefined)}
                closed={(c) => c.inMonth && schoolByDay.get(c.ad) === false}
                dayLabel={(c) => `${longDate(c.ad, calendarSystem)}: ${schoolByDay.get(c.ad) ? t('school.report.schoolDay') : t('school.report.closedDay')}`}
              />
              <p className="flex flex-wrap gap-4 text-xs text-[rgb(var(--text-secondary))]">
                <span className="inline-flex items-center gap-1.5"><i className="block h-3 w-3 rounded bg-[rgb(var(--state-success-mark)/0.25)]" aria-hidden="true" />{t('school.report.legendSchool', { count: schoolDays })}</span>
                <span className="inline-flex items-center gap-1.5"><i className="block h-3 w-3 rounded bg-[rgb(var(--state-warning-bg))]" aria-hidden="true" />{t('school.report.legendClosed', { count: days.length - schoolDays })}</span>
              </p>
            </section>

            <section aria-labelledby="report-table" className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5">
              <div>
                <h3 id="report-table" className="text-base font-bold text-[rgb(var(--text-primary))]">{t('school.report.table')}</h3>
                <p className="text-sm text-[rgb(var(--text-secondary))]">{t('school.report.tableSubRoll', { students: all.students, grades: grades.length, wholeMonth: allWholeMonth })}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <SegmentedControl
                  aria-label={t('school.report.viewLabel')}
                  value={withStudents ? 'students' : 'grades'}
                  onChange={(v) => setSearch({ rview: v === 'students' ? 'students' : undefined })}
                  tabs={[
                    { id: 'grades', label: t('school.report.gradesOnly') },
                    { id: 'students', label: t('school.report.withStudents') },
                  ]}
                />
                <Select
                  value={grade ?? ''}
                  onChange={(v) => setGrade(v || null)}
                  clearable
                  placeholder={t('school.report.allGrades')}
                  aria-label={t('school.report.grade')}
                  options={grades.map((g) => ({ value: g.grade, label: `${g.grade ? gradesLabel([g.grade], t) : t('school.report.noGrade')} · ${g.students}` }))}
                  className="w-44"
                />
                {withStudents && (
                  <>
                    <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('school.report.search')} aria-label={t('school.report.search')} prefix={<Search className="h-4 w-4" aria-hidden="true" />} className="w-full sm:w-56" />
                    <Select value={sort} onChange={(v) => v && setSort(v as ReportSort)} aria-label={t('school.report.sortLabel')} options={(['grade', 'rate', 'absences'] as const).map((s) => ({ value: s, label: t(`school.report.sort.${s}`) }))} className="w-48" />
                  </>
                )}
              </div>
              {report.data && <ReportIncomplete report={report.data} />}
              {report.isLoading ? (
                <div className="h-48 animate-pulse rounded-xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
              ) : report.isError ? (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[rgb(var(--state-danger-bg))] px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]">
                  <span>{notReady ? t('school.report.incomplete') : parseApiError(report.error).message}</span>
                  {notReady && (
                    <Button variant="outline" size="sm" onClick={() => void report.refetch()}>
                      {t('school.report.retry')}
                    </Button>
                  )}
                </div>
              ) : rows.length === 0 ? (
                <p className="text-sm text-[rgb(var(--text-secondary))]">{t('school.report.empty', { month: monthName(month) })}</p>
              ) : (
                <div role="table" aria-label={t('school.report.table')} className="overflow-x-auto rounded-xl border border-[rgb(var(--border-primary)/0.3)] text-sm">
                  <div role="row" className={cn(COLS, 'min-w-max bg-[rgb(var(--background-primary))] px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]')}>
                    {['who', 'days', 'present', 'absent', 'excused', 'rate'].map((k) => <span key={k} role="columnheader">{t(`school.report.col.${k}`)}</span>)}
                  </div>
                  {shownGrades.map((g) => (
                    <div key={g.grade || 'none'} role="rowgroup">
                      <div role="row" className={cn(COLS, 'min-w-max border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-tertiary))] px-4 py-2 font-semibold text-[rgb(var(--text-primary))]')}>
                        <span role="cell">{g.grade ? gradesLabel([g.grade], t) : t('school.report.noGrade')} <span className="font-medium text-[rgb(var(--text-secondary))]">· {t('school.report.studentsRoll', { count: g.students, wholeMonth: wholeMonthCount(g.rows) })}</span></span>
                        <span role="cell" className="tabular-nums">{fmt(g.days)}</span>
                        <span role="cell" className="tabular-nums">{fmt(g.present)}</span>
                        <span role="cell" className="tabular-nums">{fmt(g.absent)}</span>
                        <span role="cell" className="tabular-nums">{fmt(g.excused)}</span>
                        <span role="cell" className="tabular-nums">{rate(g.rate)}</span>
                      </div>
                      {withStudents &&
                        g.shownRows.map((r) => (
                          <div key={r.studentId} role="row" className={cn(COLS, 'min-w-max border-t border-[rgb(var(--border-secondary))] px-4 py-2 pl-8 text-[rgb(var(--text-secondary))]')}>
                            <span role="cell" className="truncate text-[rgb(var(--text-primary))]">{r.studentName ?? r.studentId}</span>
                            <span role="cell" className="tabular-nums" title={r.coveragePct != null ? `${r.coveragePct}%` : undefined}>
                              {r.schoolDays !== undefined && r.schoolDays > r.totalSchoolDays && r.coveragePct != null ? t('school.report.totals.daysOf', { recorded: r.totalSchoolDays, expected: r.schoolDays }) : r.totalSchoolDays}
                            </span>
                            <span role="cell" className="tabular-nums">{r.presentDays}</span>
                            <span role="cell" className={cn('tabular-nums', r.absentDays > 0 && 'font-semibold text-[rgb(var(--state-danger-fg))]')}>{r.absentDays}</span>
                            <span role="cell" className="tabular-nums">{r.excusedDays}</span>
                            <span role="cell" className="tabular-nums">{rate(rowRate(r))}</span>
                          </div>
                        ))}
                    </div>
                  ))}
                  <div role="row" className={cn(COLS, 'min-w-max border-t-2 border-[rgb(var(--border-primary)/0.5)] px-4 py-2.5 font-bold text-[rgb(var(--text-primary))]')}>
                    <span role="cell">{t('school.report.allRow', { count: all.students })}</span>
                    <span role="cell" className="tabular-nums">{fmt(all.days)}</span>
                    <span role="cell" className="tabular-nums">{fmt(all.present)}</span>
                    <span role="cell" className="tabular-nums">{fmt(all.absent)}</span>
                    <span role="cell" className="tabular-nums">{fmt(all.excused)}</span>
                    <span role="cell" className="tabular-nums">{rate(all.rate)}</span>
                  </div>
                </div>
              )}
              <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.report.tableNote')}</p>
            </section>
          </div>

          <aside aria-labelledby="report-download" className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5 xl:sticky xl:top-4">
            <h3 id="report-download" className="text-base font-bold text-[rgb(var(--text-primary))]">{t('school.report.download')}</h3>
            <p className="text-sm text-[rgb(var(--text-secondary))]">{t('school.report.downloadSubRoll', { month: monthName(month), students: all.students, wholeMonth: allWholeMonth, grades: grades.length })}</p>
            <dl className="flex flex-col gap-2 text-sm">
              {[
                [t('school.report.month'), bs ? `${monthName(month)} · ${span(month)}` : monthName(month)],
                [t('school.report.schoolDays'), t('school.report.onCalendar', { count: schoolDays })],
                ...(report.data ? [[t('school.report.through'), longDate(report.data.throughDate.slice(0, 10), calendarSystem)]] : []),
                ...(report.data?.totals?.attendedDays !== undefined ? [[t('school.report.totals.attended'), fmt(report.data.totals.attendedDays)]] : []),
                ...(report.data?.totals?.expectedRate != null ? [[
                  t('school.report.totals.expectedRate'),
                  report.data.totals.attendedDays != null && report.data.totals.schoolDays != null
                    ? `${rate(report.data.totals.expectedRate)} · ${t('school.report.totals.expectedFraction', { attended: fmt(report.data.totals.attendedDays), expected: fmt(report.data.totals.schoolDays) })}`
                    : rate(report.data.totals.expectedRate),
                ]] : []),
                ...(report.data?.totals?.markedRate != null ? [[
                  t('school.report.totals.markedRate'),
                  report.data.totals.attendedDays != null && (report.data.totals.totalSchoolDays ?? all.days) > 0
                    ? `${rate(report.data.totals.markedRate)} · ${t('school.report.totals.markedFraction', { attended: fmt(report.data.totals.attendedDays), marked: fmt(report.data.totals.totalSchoolDays ?? all.days) })}`
                    : rate(report.data.totals.markedRate),
                ]] : []),
                ...(report.data?.totals?.coveragePct != null ? [[
                  t('school.report.totals.coverage'),
                  report.data.totals.schoolDays != null
                    ? `${rate(report.data.totals.coveragePct)} · ${t('school.report.totals.coverageFraction', { marked: fmt(report.data.totals.totalSchoolDays ?? all.days), expected: fmt(report.data.totals.schoolDays) })}`
                    : rate(report.data.totals.coveragePct),
                ]] : []),
                [t('school.report.format'), t('school.report.formatValue')],
                [t('school.report.gradeNames'), t('school.report.gradeNamesValue')],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="text-[rgb(var(--text-secondary))]">{k}</dt>
                  <dd className="text-right font-semibold text-[rgb(var(--text-primary))]">{v}</dd>
                </div>
              ))}
            </dl>
            {report.data && (report.data.missingClassroomDays.length > 0 || report.data.reportingIdMissingCount > 0 || report.data.reportingGradeUnmappedCount > 0) && (
              <ul aria-label={t('school.report.toCheck')} className="flex flex-col gap-1 rounded-xl bg-[rgb(var(--state-warning-bg))] px-3 py-2 text-xs text-[rgb(var(--state-warning-fg))]">
                {report.data.missingClassroomDays.length > 0 && <li>{t('school.report.missingClassroomDays', { count: report.data.missingClassroomDays.length })}</li>}
                {report.data.reportingIdMissingCount > 0 && <li>{t('school.report.reportingIdMissing', { count: report.data.reportingIdMissingCount })}</li>}
                {report.data.reportingGradeUnmappedCount > 0 && <li>{t('school.report.reportingGradeUnmapped', { count: report.data.reportingGradeUnmappedCount })}</li>}
              </ul>
            )}
            <Button onClick={() => void download()} disabled={!report.data || rows.length === 0 || downloading} isLoading={downloading}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {t('school.report.downloadButton')}
            </Button>
            <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.report.downloadNote')}</p>
          </aside>
        </div>
      )}
    </div>
  )
}
