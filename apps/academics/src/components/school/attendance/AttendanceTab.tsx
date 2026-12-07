/**
 * The school Attendance tab (/classrooms?tab=attendance): a date bar in the
 * school's time zone, one hero band (classrooms that took attendance, who is
 * at school so far, students missing 10% or more this year), today's
 * classrooms as tiles grouped by status, grade or teacher, and a right
 * column with the watch list, by weekday and by grade. Counting follows the
 * school's attendance policy; the server decides who is chronically absent.
 * Recording happens in each classroom: a tile opens its Take attendance step
 * for the chosen date.
 *
 * Replaces the attendance dashboard and its recording drawer. ?mode=report
 * opens the monthly attendance report.
 */
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { ChevronDown, ChevronLeft, ChevronRight, Download, MessageSquare } from 'lucide-react'
import { Button, SegmentedControl, cn, useIsPhone } from '@edforge/ui'
import { usePermission } from '@edforge/abac'
import { appLinkClick, getSchoolContext } from '@edforge/config/school-context-channel'
import { csvCell } from '@edforge/ui/csv'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicYears } from '../../../hooks/useSchool'
import { addIsoDays, schoolToday } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../lib/i18n'
import { backendPending } from '../../../lib/backend-pending'
import { longDate } from '../../../lib/school-date'
import { useAttendanceOverview, useAttendancePolicy, useChronicAbsence } from '../../../hooks/useAttendance'
import { getCalendarDays } from '../../../services/academics.service'
import { sortGradeCodes } from '../../../schemas/course.form'
import { fallbackWeekend } from '../../../lib/progress'
import { schoolMarked, summarySchoolDay, type CountingPolicy } from '../../../lib/school/attendance'
import { downloadCsv, gradesLabel, todaySummary } from '../../../lib/school/classrooms'
import { gradeRates, groupTiles, isSchoolDay, schoolWeek, stepSchoolDay, type TileGroup } from '../../../lib/school/attendance-day'
import { todayLabel as todayText } from '../../../lib/school/attendance'
import { NoCurrentAcademicYearEmptyState } from '../../common'
import { MonthlyReport } from './MonthlyReport'
import { PhoneAttendanceBoard } from './PhoneAttendanceBoard'
import { PhoneMonthlyReport } from './PhoneMonthlyReport'
import { UserAvatar } from '../../common/UserAvatar'
import { Figure, Flag, PulseBand, PulseSection, StackBar } from '@edforge/ui'
import { DotRows, TrendLine } from '../Charts'
import { TodayChip } from '../Chips'
import { YearChip } from '../YearChip'
import { useClassroomsData } from '../classrooms/useClassroomsData'
import { useDayAbsentees } from '../../../hooks/useDayAbsentees'

interface AttendanceSearch {
  year?: string
  mode?: 'report'
  month?: string
  date?: string
  tgroup?: 'grade' | 'teacher'
}

const RECENT_DAYS = 18
const WATCH_SHOWN = 12

const ICON = 'grid h-9 w-9 place-items-center rounded-lg border border-[rgb(var(--border-primary)/0.45)] text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const GO = 'rounded text-sm font-semibold text-[rgb(var(--tint))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'

export function AttendanceTab() {
  // Branch before any read: the desktop board reads every classroom on its own.
  return useIsPhone() ? <PhoneAttendance /> : <DesktopAttendanceTab />
}

function PhoneAttendance() {
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as AttendanceSearch
  const schoolId = useActiveSchoolId() || ''
  const regional = getSchoolContext().resolvedSettings
  const years = useAcademicYears(schoolId, search.mode === 'report')
  const found = (years.data ?? []).find((y) => y.yearId === search.year) ?? (years.data ?? []).find((y) => y.isCurrent)
  if (search.mode === 'report' && years.isLoading) return null
  if (search.mode === 'report' && found) {
    return (
      <PhoneMonthlyReport
        schoolId={schoolId}
        year={{ yearId: found.yearId, name: found.name, isCurrent: !!found.isCurrent, startDate: found.startDate, endDate: found.endDate }}
        today={schoolToday(regional?.timezone)}
        calendarSystem={regional?.calendarSystem ?? 'gregorian'}
        onBack={() => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, mode: undefined, month: undefined })) as never, replace: true })}
      />
    )
  }
  return <PhoneAttendanceBoard />
}

function DesktopAttendanceTab() {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const search = useSearch({ strict: false }) as AttendanceSearch
  const regional = getSchoolContext().resolvedSettings
  // One sections summary for every classroom's day (S4-03): no roster, register or gradebook read per classroom.
  const data = useClassroomsData(schoolId, search.year, undefined, search.date, { summary: true })
  const { year, term, today, day, todayKind, calendarSystem } = data
  const policyQuery = useAttendancePolicy(schoolId)
  const policy = policyQuery.data?.countingPolicy as CountingPolicy | undefined
  const weekend = fallbackWeekend(calendarSystem)
  const [showAbsent, setShowAbsent] = useState(false)
  const group: TileGroup = search.tgroup ?? 'status'
  const canCloseDay = usePermission('edit', 'calendar', schoolId)

  const setSearch = (patch: Partial<AttendanceSearch>) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true })

  const from = addIsoDays(day, -45)
  const calendarQuery = useQuery({
    queryKey: ['calendar-dates', schoolId, 'range', from, today],
    queryFn: () => getCalendarDays(schoolId, from, today),
    enabled: !!schoolId,
    staleTime: 10 * 60 * 1000,
    retry: false,
  })
  const calendar = useMemo(() => new Map((calendarQuery.data ?? []).map((d) => [d.date.slice(0, 10), d.isInstructionalDay])), [calendarQuery.data])
  const prevDay = stepSchoolDay(day, -1, today, calendar, weekend)
  const nextDay = stepSchoolDay(day, 1, today, calendar, weekend)
  const goDay = (d: string | null) => d && setSearch({ date: d === today ? undefined : d })

  const overview = useAttendanceOverview({ schoolId, academicYearId: year?.yearId ?? '', date: day, enabled: !!year?.yearId })

  const items = data.summaryItems
  const dayKnown = items !== null && todayKind === 'school'
  const school = summarySchoolDay(items ?? [], policy)
  const totals = todaySummary(data.rows)
  // "X of N students marked" counts the school's enrolled students, as Academics and Students do; tiles keep their rosters.
  const headline = schoolMarked(overview.data?.todaySummary)
  // Names only on "See who", and only from the classrooms the summary says have someone absent.
  const absentIds = useMemo(() => (items ?? []).filter((i) => (i.attendance.byStatus?.absent ?? 0) > 0).map((i) => i.sectionId), [items])
  const absentees = useDayAbsentees(schoolId, day, absentIds, showAbsent && dayKnown)

  const yearStart = (year?.startDate ?? day).slice(0, 10)
  const chronic = useChronicAbsence({ schoolId, academicYearId: year?.yearId ?? '', startDate: yearStart, endDate: day, limit: WATCH_SHOWN })
  const chronicPct = chronic.data?.chronicThresholdPct ?? policy?.chronicThresholdPct ?? 10
  const byGrade = gradeRates(overview.data?.breakdowns?.byGrade, sortGradeCodes)
  const week = schoolWeek(weekend, regional?.weekStartsOn)
  const byWeekday = week.filter((d) => overview.data?.dayOfWeekPattern?.[d]).map((d) => ({ key: d, label: t(`school.attendance.weekday.${d}`), value: Math.round((overview.data?.dayOfWeekPattern?.[d]?.avgRate ?? 0) * 10) / 10 }))
  const recent = (overview.data?.trend ?? [])
    .filter((p) => p.date.slice(0, 10) <= day && isSchoolDay(p.date.slice(0, 10), calendar, weekend))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-RECENT_DAYS)
    .map((p) => ({ key: p.date, label: longDate(p.date.slice(0, 10), calendarSystem), value: Math.round(Math.min(100, p.attendanceRate) * 10) / 10 }))
  const chronicLine = 100 - chronicPct

  const weekdayName = new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })
  const adShort = new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
  const excusedCounts = policy?.excusedTreatment === 'present_for_rate'
  const tiles = groupTiles(data.rows, group, sortGradeCodes)
  // A past day reads as that day, not as today (#976 QA P2).
  const isToday = day === today
  const dayText = longDate(day, calendarSystem)
  const takenLabel = isToday ? t('school.attendance.taken') : t('school.attendance.takenPast')
  const atSchoolLabel = isToday ? t('school.attendance.atSchool') : t('school.attendance.atSchoolPast')
  const absentLabel = isToday ? t('school.attendance.absentToday') : t('school.attendance.absentOn', { date: dayText })

  if (!data.isLoading && !year) return <NoCurrentAcademicYearEmptyState />

  if (search.mode === 'report' && year) {
    return (
      <MonthlyReport
        schoolId={schoolId}
        years={data.years}
        year={year}
        today={today}
        calendarSystem={calendarSystem}
        onYear={(id) => setSearch({ year: id })}
        onBack={() => setSearch({ mode: undefined, month: undefined })}
      />
    )
  }

  const exportToday = () => {
    const header = ['classroom', 'grades', 'teacher', 'recorded', 'students', 'status'].map((k) => t(`school.attendance.csv.${k}`))
    const lines = data.rows.filter((r) => r.isActive).map((r) => [r.title, gradesLabel(r.grades, t), r.teacherName, r.today.recorded, r.today.total, todayText(r.today, t)].map(csvCell).join(','))
    downloadCsv([header.map(csvCell).join(','), ...lines].join('\r\n') + '\r\n', `attendance-${day}.csv`)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5">
          <button type="button" className={ICON} onClick={() => goDay(prevDay)} disabled={!prevDay} aria-label={t('school.attendance.prevDay')}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className={ICON} onClick={() => goDay(nextDay)} disabled={!nextDay} aria-label={t('school.attendance.nextDay')}>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-[rgb(var(--text-primary))]">{calendarSystem === 'bikram_sambat' ? `${weekdayName}, ${longDate(day, calendarSystem)}` : `${weekdayName}, ${adShort}`}</h2>
          <p className="text-sm text-[rgb(var(--text-secondary))]">
            {calendarSystem === 'bikram_sambat' ? adShort : ''}
            {day === today ? `${calendarSystem === 'bikram_sambat' ? ' · ' : ''}${t('school.attendance.today')}` : ''}
            {' · '}
            {t('school.attendance.dailyPresence')}
          </p>
        </div>
        {day !== today && (
          <Button variant="ghost" size="sm" onClick={() => setSearch({ date: undefined })}>
            {t('school.attendance.backToToday')}
          </Button>
        )}
        <span className="flex-1" />
        {canCloseDay && (
          <a href="/calendar" onClick={appLinkClick('/calendar')} className="inline-flex h-9 items-center rounded-lg border border-[rgb(var(--border-primary)/0.45)] px-3 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]">
            {t('school.attendance.markClosed')}
          </a>
        )}
        <Menu as="div" className="relative">
          <MenuButton className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[rgb(var(--border-primary)/0.45)] px-3 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]">
            <Download className="h-4 w-4" aria-hidden="true" />
            {t('school.classrooms.export')}
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          </MenuButton>
          <MenuItems anchor="bottom end" className="z-50 mt-1 flex min-w-60 flex-col gap-0.5 rounded-xl bg-[rgb(var(--background-secondary))] p-1.5 shadow-lg ring-1 ring-[rgb(var(--border-primary)/0.3)] focus:outline-none">
            <MenuItem>
              <button type="button" onClick={exportToday} className="flex h-9 items-center rounded-lg px-2.5 text-left text-sm text-[rgb(var(--text-primary))] data-[focus]:bg-[rgb(var(--background-tertiary))]">
                {t('school.attendance.exportDay')}
              </button>
            </MenuItem>
            <MenuItem>
              <button type="button" onClick={() => setSearch({ mode: 'report' })} className="flex h-9 items-center rounded-lg px-2.5 text-left text-sm text-[rgb(var(--text-primary))] data-[focus]:bg-[rgb(var(--background-tertiary))]">
                {t('school.attendance.exportMonth')}
              </button>
            </MenuItem>
          </MenuItems>
        </Menu>
      </div>

      <PulseBand
        label={t('school.attendance.heroLabel')}
        head={
          <>
            {year && <YearChip years={data.years} value={year.yearId} onChange={(id) => setSearch({ year: id, date: undefined })} />}
            {term && <span>{term.name}</span>}
            <span className="flex-1" />
            <span>{excusedCounts ? t('school.attendance.policyExcusedPresent') : t('school.attendance.policyExcusedAbsent')}</span>
          </>
        }
      >
        {todayKind === 'school' ? (
          <PulseSection
            tone="blue"
            label={takenLabel}
            value={<Figure name="classroomsTaken" value={`${totals.taken}/${totals.expected}`}>{t('school.classrooms.hero.ofExpected', { taken: totals.taken, expected: totals.expected })}</Figure>}
            unit={t('school.attendance.expected')}
            caption={[t('school.classrooms.hero.notTaken', { count: totals.notTaken }), t('school.classrooms.hero.inProgress', { count: totals.inProgress })].join(' · ')}
            action={
              group !== 'status' ? (
                <button type="button" className={GO} onClick={() => setSearch({ tgroup: undefined })}>{t('school.attendance.notTakenFirst')}</button>
              ) : undefined
            }
          >
            <StackBar
              label={t('school.classrooms.hero.attendanceBar', { taken: totals.taken, part: totals.inProgress, none: totals.notTaken })}
              parts={[{ value: totals.taken, tone: 'done' }, { value: totals.inProgress, tone: 'part' }, { value: totals.notTaken, tone: 'rest' }]}
            />
          </PulseSection>
        ) : (
          <PulseSection tone="blue" label={takenLabel} value={todayKind === 'no_school' ? t('school.classrooms.hero.noSchool') : '—'} caption={todayKind === 'no_school' ? t('school.classrooms.hero.noSchoolCaption') : t('school.classrooms.hero.yearClosed')} />
        )}
        <PulseSection
          tone="teal"
          label={atSchoolLabel}
          value={!dayKnown || school.rateSoFar === null ? '—' : `${school.rateSoFar}%`}
          unit={dayKnown && headline ? <Figure name="marked" value={`${headline.marked}/${headline.enrolled}`}>{t('school.attendance.marked', { marked: headline.marked, total: headline.enrolled })}</Figure> : undefined}
          caption={dayKnown && school.marked > 0 ? [t('school.attendance.absentCount', { count: school.absent }), t('school.attendance.tardyPresent', { count: school.tardy })].join(' · ') : undefined}
          action={dayKnown && school.absent > 0 ? <button type="button" className={GO} aria-expanded={showAbsent} onClick={() => setShowAbsent((v) => !v)}>{t('school.attendance.seeWho')}</button> : undefined}
        />
        <PulseSection tone="red" label={t('school.attendance.thisYear')} caption={chronic.data ? t('school.attendance.sinceJoined', { count: chronic.data.tooNewCount }) : undefined}>
          <div className="flex flex-wrap items-center gap-2">
            {chronic.data ? (
              <Flag tone="red" count={chronic.data.total} label={t('school.attendance.missing', { pct: chronicPct })} href="#attendance-watch" />
            ) : (
              <span className="text-sm text-[rgb(var(--text-tertiary))]">—</span>
            )}
          </div>
        </PulseSection>
      </PulseBand>

      {showAbsent && dayKnown && school.absent > 0 && (
        <section aria-label={absentLabel} aria-busy={absentees.isLoading} className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-4">
          {absentees.isError ? (
            <div className="flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--state-danger-fg))]">
              <span role="alert">{t('school.attendance.absentFailed')}</span>
              <Button variant="ghost" size="sm" onClick={absentees.refetch}>{t('school.attendance.retry')}</Button>
            </div>
          ) : absentees.isLoading ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: Math.min(6, school.absent) }).map((_, i) => <div key={i} className="h-9 animate-pulse rounded-lg bg-[rgb(var(--background-tertiary))]" />)}
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {absentees.records.map((r) => (
                <li key={`${r.sectionId}:${r.studentId}`} className="flex items-center gap-2.5 text-sm">
                  <UserAvatar userName={r.studentName ?? r.studentId} size="sm" />
                  <span className="min-w-0">
                    <b className="block truncate font-semibold text-[rgb(var(--text-primary))]">{r.studentName ?? r.studentId}</b>
                    <span className="block truncate text-xs text-[rgb(var(--text-tertiary))]">
                      {[data.rows.find((x) => x.id === r.sectionId)?.title ?? r.courseName ?? '', r.excuseReason || t('school.attendance.noReasonYet')].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <section aria-labelledby="attendance-tiles" className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 id="attendance-tiles" className="flex-1 text-base font-bold text-[rgb(var(--text-primary))]">{isToday ? t('school.attendance.classroomsToday') : t('school.attendance.classroomsOn', { date: dayText })}</h3>
              <SegmentedControl
                aria-label={t('school.attendance.groupLabel')}
                value={group}
                onChange={(g) => setSearch({ tgroup: g === 'status' ? undefined : (g as 'grade' | 'teacher') })}
                tabs={(['status', 'grade', 'teacher'] as const).map((g) => ({ id: g, label: t(`school.attendance.by.${g}`) }))}
              />
            </div>
            {data.isLoading ? (
              <div className="h-40 animate-pulse rounded-xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
            ) : tiles.length === 0 ? (
              <p className="text-sm text-[rgb(var(--text-secondary))]">{t('school.gradebook.noClassrooms')}</p>
            ) : (
              tiles.map((g) => (
                <div key={g.key} className="flex flex-col gap-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
                    {group === 'status' ? t(`school.attendance.status.${g.key}`) : group === 'grade' ? gradesLabel([g.key], t) : g.key} · {g.rows.length}
                  </h4>
                  <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 2xl:grid-cols-3">
                    {g.rows.map((r) => (
                      <li key={`${g.key}:${r.id}`}>
                        <Link
                          to="/classrooms/$sectionId"
                          params={{ sectionId: r.id }}
                          search={{ tab: 'progress', mode: 'attendance', date: day === today ? undefined : day } as never}
                          aria-label={t('school.attendance.tileAria', { name: r.title, state: todayText(r.today, t) })}
                          className="flex items-center gap-3 rounded-xl border border-[rgb(var(--border-primary)/0.3)] px-3.5 py-3 hover:border-[rgb(var(--tint))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
                        >
                          <span className="flex w-14 flex-none flex-col">
                            <b className="text-lg font-bold tabular-nums text-[rgb(var(--text-primary))]">{r.today.state === 'off' ? '—' : `${r.today.recorded}/${r.today.total}`}</b>
                            {r.today.state !== 'off' && <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.attendance.rostered')}</span>}
                          </span>
                          <span className="min-w-0 flex-1">
                            <b className="block truncate text-sm font-semibold text-[rgb(var(--text-primary))]">{r.title}</b>
                            <span className="block truncate text-xs text-[rgb(var(--text-tertiary))]">{gradesLabel(r.grades, t)} · {r.teacherName}</span>
                          </span>
                          <TodayChip today={r.today} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
            <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.attendance.tilesNote')}</p>
          </section>

          <section aria-labelledby="attendance-recent" className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5">
            <div>
              <h3 id="attendance-recent" className="text-base font-bold text-[rgb(var(--text-primary))]">{t('school.attendance.recent', { count: RECENT_DAYS })}</h3>
              <p className="text-sm text-[rgb(var(--text-secondary))]">{t('school.attendance.recentSub')}</p>
            </div>
            {recent.length === 0 ? (
              <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('school.attendance.noRecent')}</p>
            ) : (
              <TrendLine points={recent} line={90} min={Math.min(80, ...recent.map((p) => Math.floor(p.value ?? 100) - 2))} label={t('school.attendance.recentAria', { count: recent.length })} lineLabel={t('school.attendance.line90')} />
            )}
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <section id="attendance-watch" aria-labelledby="attendance-watch-h" className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5">
            <div>
              <h3 id="attendance-watch-h" className="text-base font-bold text-[rgb(var(--text-primary))]">{t('school.attendance.missing', { pct: chronicPct })}</h3>
              <p className="text-sm text-[rgb(var(--text-secondary))]">{t('school.attendance.watchSub')}</p>
            </div>
            {chronic.isError && !chronic.data ? (
              <div className="flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--state-danger-fg))]">
                <span role="alert">{t('school.attendance.watchFailed')}</span>
                <Button variant="ghost" size="sm" onClick={() => void chronic.refetch()}>{t('school.attendance.retry')}</Button>
              </div>
            ) : !chronic.data ? (
              <div className="flex flex-col gap-2.5" aria-busy="true">
                {Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-9 animate-pulse rounded-lg bg-[rgb(var(--background-tertiary))]" />)}
              </div>
            ) : chronic.data.items.length === 0 ? (
              <p className="text-sm text-[rgb(var(--text-secondary))]">{t('school.attendance.noneMissing')}</p>
            ) : (
              <ul className="flex flex-col gap-2.5">
                {chronic.data.items.map((s) => (
                  <li key={s.studentId} className="flex items-center gap-3 text-sm">
                    <UserAvatar userName={s.studentName} size="sm" />
                    <span className="min-w-0 flex-1">
                      <b className="block truncate font-semibold text-[rgb(var(--text-primary))]">{s.studentName}</b>
                      <span className="block truncate text-xs text-[rgb(var(--text-tertiary))]">
                        {t('school.attendance.watchLine', { classroom: s.gradeLevel ? gradesLabel([s.gradeLevel], t) : '', missed: s.absentDays, days: s.recordedDays })}
                      </span>
                    </span>
                    <b className={cn('tabular-nums', s.attendanceRate < chronicLine ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-primary))]')}>{Math.round(s.attendanceRate * 10) / 10}%</b>
                  </li>
                ))}
              </ul>
            )}
            {chronic.data && chronic.data.total > chronic.data.items.length && (
              <p className="text-xs text-[rgb(var(--text-secondary))]">{t('school.attendance.watchMore', { shown: chronic.data.items.length, total: chronic.data.total })}</p>
            )}
            {chronic.data?.partial && <p className="text-xs text-[rgb(var(--state-warning-fg))]">{t('school.attendance.watchPartial')}</p>}
            {chronic.data && chronic.data.tooNewCount > 0 && (
              <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.attendance.tooNew', { count: chronic.data.tooNewCount, days: chronic.data.minimumRecordedDays })}</p>
            )}
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              onClick={() => backendPending(t('school.attendance.textGuardians'), ['POST /messages · classroom teachers, guardians of absent students'], { everyClick: true })}
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              {t('school.attendance.textGuardians')}
            </Button>
          </section>

          {byWeekday.length > 0 && (
            <section aria-labelledby="attendance-weekday" className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5">
              <div>
                <h3 id="attendance-weekday" className="text-base font-bold text-[rgb(var(--text-primary))]">{t('school.attendance.byWeekday')}</h3>
                <p className="text-sm text-[rgb(var(--text-secondary))]">{t('school.attendance.byWeekdaySub', { first: byWeekday[0].label, last: byWeekday[byWeekday.length - 1].label })}</p>
              </div>
              <DotRows items={byWeekday} min={Math.min(80, ...byWeekday.map((d) => Math.floor(d.value) - 2))} line={90} label={t('school.attendance.byWeekday')} lineLabel={t('school.attendance.line90')} />
            </section>
          )}

          {byGrade.length > 0 && (
            <section aria-labelledby="attendance-grade" className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5">
              <div>
                <h3 id="attendance-grade" className="text-base font-bold text-[rgb(var(--text-primary))]">{t('school.attendance.byGrade')}</h3>
                <p className="text-sm text-[rgb(var(--text-secondary))]">{t('school.attendance.byGradeSub')}</p>
              </div>
              <DotRows
                items={byGrade.map((g) => ({ key: g.grade, label: gradesLabel([g.grade], t), value: g.rate, note: t('school.insights.studentsCount', { count: g.count }) }))}
                min={Math.min(80, ...byGrade.map((g) => Math.floor(g.rate) - 2))}
                line={90}
                label={t('school.attendance.byGrade')}
                lineLabel={t('school.attendance.line90')}
              />
            </section>
          )}
        </div>
      </div>

    </div>
  )
}
