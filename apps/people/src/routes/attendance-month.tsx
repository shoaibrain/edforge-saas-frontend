/**
 * People › Attendance › This month (/people/attendance?mode=month), the
 * approved "Staff attendance this month" (P12): one shared DataTable on every
 * width, the month of every person as a strip of school days, read from the
 * range read of saved days and the month's approved leave. Only leaders who
 * keep staff attendance see it (D-19); a school with it off is told so.
 * Search, preset (`show`), department (`dept`), month (`month`), sort and the
 * open row live in the address.
 */
import { useCallback, useMemo, type ReactNode } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { CalendarDays, Check, ClipboardCheck } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { useTenantContext } from '@edforge/forms'
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  MobilePageFrame,
  NoAccess,
  PageActions,
  PageHero,
  TableBeside,
  cn,
  focusRing,
  useIsPhone,
  usePageActions,
  useTableUrlState,
  useTableView,
  type ListSearch,
  type ListStateKind,
} from '@edforge/ui'
import { appLinkClick } from '@edforge/config/school-context-channel'
import { useActiveSchoolId } from '../stores/app.store'
import { usePeopleRoster, useSchoolConfig, useSchoolDays, useSchoolLeave, useStaffAttendance } from '../hooks/usePeopleData'
import { useWeekClosures } from '../hooks/useWeekClosures'
import {
  buildAttendanceMonth,
  calendarKindOf,
  departmentsOf,
  inDepartment,
  inMonthPreset,
  jobKey,
  matchesSearch,
  monthLabel,
  monthPresetCounts,
  MONTH_PRESETS,
  openDaysOf,
  schoolMonthOf,
  shiftMonth,
  worstFirst,
  type AttendanceSearch,
  type MonthPerson,
  type MonthPreset,
  type SchoolMonth,
} from '../lib/people'
import { monthSheet } from '../components/attendance-month/month-sheet'
import { useMonthWords } from '../components/attendance-month/month-cells'
import { AttendanceQuickLook } from '../components/attendance-month/AttendanceQuickLook'
import { TileButton } from '../components/people-ui/kit'
import { OfflineFresh } from '../components/people-ui/OfflineFresh'
import { usePush } from './phone/push'

/** The school's month and the five before it, for the month filter. */
const MONTHS_BACK = 5

const LINK = cn('rounded font-semibold text-[rgb(var(--tint-ink))] hover:underline', focusRing)

export function AttendanceMonth() {
  const { t, i18n } = useTranslation('people')
  const ne = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const push = usePush()
  const phone = useIsPhone()
  const raw = useSearch({ strict: false }) as AttendanceSearch
  const schoolId = useActiveSchoolId()
  const leader = useIsSchoolLead(schoolId)
  const admin = useIsTenantAdmin()
  const archetype = useTenantContext().archetype ?? null
  const { today, calendar } = useSchoolDate()
  const kind = calendarKindOf(calendar)
  const n = (v: number) => localDigits(v, i18n.language)

  const config = useSchoolConfig(schoolId)
  const enabled = config.data?.features?.staffAttendance === true
  const reads = enabled && leader

  const current = useMemo(() => schoolMonthOf(today, kind), [today, kind])
  const months = useMemo(() => {
    const out: SchoolMonth[] = [current]
    for (let i = 0; i < MONTHS_BACK; i += 1) out.push(schoolMonthOf(shiftMonth(out[i], -1), kind))
    return out
  }, [current, kind])
  const month = months.find((m) => m.from === raw.month) ?? current
  const monthName = monthLabel(month, ne).split(' ')[0]

  const roster = usePeopleRoster(schoolId, {})
  const leave = useSchoolLeave(schoolId, month.from, month.to, reads)
  const attendance = useStaffAttendance(schoolId, month.from, month.to, reads)
  const schoolDays = useSchoolDays(schoolId)
  const closures = useWeekClosures(schoolId, month.from, month.to)
  const open = useMemo(() => openDaysOf(month, schoolDays, closures), [month, schoolDays, closures])

  const saved = attendance.data?.days
  const everyone = useMemo(
    () => buildAttendanceMonth({ rows: roster.rows, month, open, saved: saved ?? [], leaves: leave.data?.items ?? [] }).sort(worstFirst),
    [roster.rows, month, open, saved, leave.data],
  )

  const jobOf = useCallback((p: MonthPerson) => [t(jobKey(p.row.staff.role), { defaultValue: p.row.staff.role }), p.row.staff.title].filter(Boolean).join(' · '), [t])
  const wordsOf = useMonthWords()
  const departments = useMemo(() => departmentsOf(everyone.map((p) => p.row)), [everyone])
  const sheet = useMemo(
    () =>
      monthSheet({
        t,
        archetype,
        monthName,
        departments,
        months: months.slice(1).map((m) => ({ value: m.from, label: monthLabel(m, ne) })),
        currentMonth: monthLabel(current, ne),
        jobOf,
        wordsOf,
      }),
    [t, archetype, monthName, departments, months, current, ne, jobOf, wordsOf],
  )

  const go = useCallback(
    (next: ListSearch) => void navigate({ to: '/attendance', search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true }),
    [navigate],
  )
  const url = useTableUrlState(raw as Record<string, unknown>, go, sheet)
  const preset = MONTH_PRESETS.find((p) => p === url.preset) as MonthPreset | undefined
  const dept = url.filter('dept')
  const searched = useMemo(() => everyone.filter((p) => matchesSearch(p.row, url.query.q, jobOf(p)) && (!dept || inDepartment(p.row, dept))), [everyone, url.query.q, jobOf, dept])
  const counts = useMemo(() => monthPresetCounts(searched), [searched])
  const rows = useMemo(() => (preset ? searched.filter((p) => inMonthPreset(p, preset)) : searched), [searched, preset])
  const [view, keepView] = useTableView('people.attendance.month', raw.view)

  const openRow = url.query.sel ? everyone.find((p) => p.row.id === url.query.sel) : undefined
  const openProfile = (p: MonthPerson) => void navigate({ to: '/staff/$staffId', params: { staffId: p.row.id }, search: {} })
  const closeOpen = () => {
    const id = url.query.sel
    url.select(undefined)
    if (id) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus())
  }
  const markToday = () => void navigate({ to: '/attendance', search: { mode: 'mark' } })
  const markAction = { label: t('attendanceMonth.markToday'), short: t('attendanceMonth.markToday'), kind: 'filled' as const, icon: Check, onPress: markToday }
  usePageActions(!phone && reads ? [markAction] : null)

  if (!schoolId) return null

  const title = t('attendance.title')
  const frame = (body: ReactNode) =>
    phone ? (
      <MobilePageFrame chrome="root" title={title}>
        {body}
      </MobilePageFrame>
    ) : (
      <div className="flex flex-col gap-5 p-6">
        <PageHero variant="page" title={title} />
        {body}
      </div>
    )
  if (!leader) return frame(<NoAccess level={2} title={t('attendance.noAccess')} who={t('attendance.leadsOnly')} />)
  if (config.isSuccess && !enabled) {
    const settings = '/settings/school#attendance'
    return frame(
      <EmptyState
        size="card"
        icon={<ClipboardCheck />}
        title={t('attendance.off.title')}
        description={admin ? t('attendance.off.body') : t('attendance.off.askAdmin')}
        action={
          admin ? (
            <a className={LINK} href={settings} onClick={appLinkClick(settings)}>
              {t('attendance.off.turnOn')}
            </a>
          ) : undefined
        }
      />,
    )
  }

  const failed = config.isError || !!roster.error || attendance.isError || leave.isError
  const loading = !config.isSuccess || !roster.ready || attendance.isPending || leave.isPending
  const retry = () => {
    if (config.isError) void config.refetch()
    roster.refetch()
    void attendance.refetch()
    void leave.refetch()
  }
  const nothingSaved = !loading && !failed && (saved?.length ?? 0) === 0
  const isCurrent = month.from === current.from

  const adDay = (d: string) => localDigits(new Intl.DateTimeFormat(ne === 'ne' ? 'ne-NP' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`)), i18n.language)
  const sub = t(month.kind === 'bs' ? 'attendanceMonth.sub.bs' : 'attendanceMonth.sub.ad', {
    count: open.size,
    n: n(open.size),
    month: `${monthName} ${n(month.year)}`,
    from: adDay(month.from),
    to: adDay(month.to),
  })

  const state: ListStateKind | null = loading ? 'loading' : rows.length === 0 ? 'filtered' : null
  const q = url.query.q
  const stateView =
    state === 'filtered' ? (
      <p role="status" className="m-0 px-1 py-4 text-sm text-[rgb(var(--text-secondary))]">
        {q ? (
          <>
            {t('staffDir.filtered.match', { q })}
            <button type="button" className={LINK} onClick={() => url.set({ q: undefined })}>
              {t('staffDir.filtered.clear')}
            </button>
            .
          </>
        ) : (
          <>
            {t('staffDir.filtered.none')}
            <button type="button" className={LINK} onClick={url.clear}>
              {t('staffDir.filtered.showAll')}
            </button>
          </>
        )}
      </p>
    ) : undefined

  const body = failed ? (
    <ErrorState size="card" title={t('staffList.error')} action={<Button variant="secondary" onClick={retry}>{t('attendance.desktop.retry')}</Button>} />
  ) : nothingSaved ? (
    <EmptyState
      size="card"
      icon={<CalendarDays />}
      title={isCurrent ? t('attendanceMonth.empty.title') : t('attendanceMonth.empty.titlePast', { month: monthLabel(month, ne) })}
      description={t('attendanceMonth.empty.body')}
      action={isCurrent ? <Button onClick={markToday}><Check className="h-4 w-4" aria-hidden="true" />{t('attendanceMonth.markToday')}</Button> : undefined}
    />
  ) : (
    <>
      <TableBeside
        kind="quick"
        side={
          openRow && !phone ? (
            <AttendanceQuickLook key={openRow.row.id} person={openRow} schoolDays={open.size} archetype={archetype} onClose={closeOpen} onOpen={() => openProfile(openRow)} />
          ) : undefined
        }
      >
        <DataTable
          sheet={sheet}
          rows={rows}
          url={url}
          counts={counts}
          total={everyone.length}
          openId={openRow?.row.id}
          onOpen={(p) => (!p ? closeOpen() : phone ? push({ to: '/staff/$staffId', params: { staffId: p.row.id }, search: {} }).onPress() : url.toggle(p.row.id))}
          view={view}
          onView={(v) => {
            keepView(v)
            go({ view: undefined })
          }}
          state={state}
          stateView={stateView}
        />
      </TableBeside>
      {!phone && !loading && <p className="m-0 px-1 text-sm text-[rgb(var(--text-secondary))]">{t('attendanceMonth.key')}</p>}
    </>
  )

  if (phone) {
    return (
      <MobilePageFrame
        title={title}
        chrome="pushed"
        subtitle={sub}
        back={{ label: t('attendanceMonth.back'), ...push({ to: '/attendance', search: {} }) }}
        state={failed ? 'error' : 'ready'}
        onRetry={retry}
        errorTitle={t('staffList.error')}
      >
        <OfflineFresh asOf={attendance.dataUpdatedAt || null} className="m-0" />
        {!failed && body}
      </MobilePageFrame>
    )
  }

  return (
    <div className="flex flex-col gap-4 p-6 pb-24">
      <PageHero
        variant="page"
        title={title}
        description={sub}
        menu={<PageActions primary={<TileButton solid icon={<Check />} onClick={markToday}>{t('attendanceMonth.markToday')}</TileButton>} />}
      />
      <OfflineFresh asOf={attendance.dataUpdatedAt || null} />
      {body}
    </div>
  )
}
