/**
 * Staff attendance upright on a phone: the day list (#756 §6.4, §6.5, D6), a
 * People place that keeps the dock. "Today · 21 of 24 in", then one row per
 * person: in (with the time when one was saved), not in, or on leave. The one
 * data view: the toolbar, Status (In, Not in, On leave) in the sheet, chips,
 * the honest filtered-empty state.
 *
 * Marking is the task screen: "Take attendance", or a row, opens the register
 * (`?mode=mark`), where the dock hides. On its side the phone keeps the
 * register at this address, as before.
 *
 * It reads what the People overview reads: the roster (staff and the leave
 * around today) and the day's staff attendance under the same query key, so
 * no new request. A day before the roster's leave window (the register's day
 * picker goes back that far) reads that month's leave as the register does,
 * on its key. Until the day is saved no one is called in or not in: only
 * approved full-day leave is known.
 *
 * Desktop and tablet show the same day list in the desktop page frame
 * (`frame="desktop"`, S2-16): the title with Take attendance, the toolbar,
 * then the rows; a day with no register saved says so instead of listing
 * everyone as unmarked.
 */
import { useMemo, type ReactNode } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { CalendarDays } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { appLinkClick } from '@edforge/config/school-context-channel'
import {
  Button,
  EmptyState,
  NoAccess,
  ErrorState,
  FilterSheet,
  GroupedList,
  ListFilterEmpty,
  ListToolbar,
  MobileCardRow,
  MobilePageFrame,
  StatusWord,
  decodeFilters,
  encodeFilters,
  useListFilters,
} from '@edforge/ui'
import { OfflineFresh } from '../../components/people-ui/OfflineFresh'
import { StaffAvatar } from '../../components/people-ui/StaffAvatar'
import { useActiveSchoolId } from '../../stores/app.store'
import { rosterLeaveWindow, usePeopleRoster, useSchoolConfig, useSchoolLeave, useStaffAttendance } from '../../hooks/usePeopleData'
import { buildRegister, calendarKindOf, dayStatusOf, inToday, jobKey, schoolMonthOf, type AttendanceSearch, type DayStatus, type RegisterLine } from '../../lib/people'
import { attendanceGroups } from '../../lib/people/list-filters'
import { usePush } from './push'

/** The board's order: who is in (by the time they came), then who is not, then who is on leave. */
const ORDER: Record<DayStatus, number> = { in: 0, unmarked: 1, notIn: 2, leave: 3 }

export function PortraitAttendance({ frame = 'phone' }: { frame?: 'phone' | 'desktop' } = {}) {
  const desktop = frame === 'desktop'
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const push = usePush()
  const search = useSearch({ strict: false }) as AttendanceSearch
  const schoolId = useActiveSchoolId()
  const isLead = useIsSchoolLead(schoolId)
  const isAdmin = useIsTenantAdmin()
  const { today, calendar, format } = useSchoolDate()
  const date = search.date && search.date <= today ? search.date : today
  const config = useSchoolConfig(schoolId)
  const enabled = config.data?.features?.staffAttendance === true
  const roster = usePeopleRoster(schoolId, { leave: true })
  const att = useStaffAttendance(schoolId, date, date, enabled && isLead)
  const day = att.data?.days.find((d) => d.date === date)
  // The roster's leave covers the days around today; an earlier day reads its month's leave, as the register does.
  const window = rosterLeaveWindow(today)
  const inWindow = date >= window.from && date <= window.to
  const month = useMemo(() => schoolMonthOf(date, calendarKindOf(calendar)), [date, calendar])
  const monthLeave = useSchoolLeave(schoolId, month.from, month.to, enabled && isLead && !inWindow)
  const leaves = inWindow ? roster.leaves : monthLeave.data?.items
  const lines = useMemo(() => buildRegister(roster.rows, leaves ?? [], day, date), [roster.rows, leaves, day, date])
  const n = (v: number) => localDigits(v, i18n.language)

  const q = (search.q ?? '').trim().toLowerCase()
  const scoped = useMemo(
    () =>
      lines
        .filter((l) => !q || l.row.name.toLowerCase().includes(q))
        .slice()
        .sort((a, b) => ORDER[dayStatusOf(a)] - ORDER[dayStatusOf(b)] || (a.checkIn ?? '99').localeCompare(b.checkIn ?? '99') || a.row.name.localeCompare(b.row.name)),
    [lines, q],
  )
  const set = (patch: Partial<AttendanceSearch>) => void navigate({ to: '/attendance', search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }), replace: true })
  const groups = useMemo(() => attendanceGroups(t, scoped), [t, scoped])
  const value = useMemo(() => decodeFilters(search.filters), [search.filters])
  const filters = useListFilters(groups, value, (next) => set({ filters: encodeFilters(next) }))
  const rows = filters.filter(scoped)
  const mark: Record<string, unknown> = search.date ? { mode: 'mark', date: search.date } : { mode: 'mark' }

  if (!schoolId) return null
  const title = t('attendance.phone.title')
  const listName = t('phoneLists.attendance.list')
  if (!isLead || (config.isSuccess && !enabled)) {
    const settings = '/settings/school#attendance'
    const Frame = ({ children }: { children: ReactNode }) =>
      desktop ? (
        <div className="flex flex-col gap-5 p-6">
          <h1 className="title-1 m-0 text-[rgb(var(--text-primary))]">{title}</h1>
          {children}
        </div>
      ) : (
        <MobilePageFrame chrome="root" title={title}>
          {children}
        </MobilePageFrame>
      )
    return (
      <Frame>
        {!isLead ? (
          <NoAccess level={2} title={t('attendance.noAccess')} who={t('attendance.leadsOnly')} />
        ) : (
          <EmptyState
            size="card"
            title={t('attendance.off.title')}
            description={isAdmin ? t('attendance.off.body') : t('attendance.off.askAdmin')}
            action={
              isAdmin ? (
                <a className="inline-flex h-11 items-center px-4 text-base font-semibold text-[rgb(var(--tint))] no-underline" href={settings} onClick={appLinkClick(settings)}>
                  {t('attendance.off.turnOn')}
                </a>
              ) : undefined
            }
          />
        )}
      </Frame>
    )
  }

  const loading = !config.isSuccess || !roster.ready || att.isPending || (!inWindow && monthLeave.isPending)
  // A configuration that cannot be read leaves the day's read off: say so and offer a retry, never a spinner for ever.
  const failed = config.isError || !!roster.error || att.isError || (!inWindow && monthLeave.isError)
  const dayName = date === today ? t('attendance.today') : format(date, 'monthDay')
  const tally = inToday(lines, day)
  const header = tally ? t('attendance.phone.day.header', { day: dayName, n: n(tally.in), of: n(tally.of) }) : t('attendance.phone.day.notTaken', { day: dayName })

  const meta = (l: RegisterLine) => {
    switch (dayStatusOf(l)) {
      case 'in':
        if (l.status === 'late') return <span className="text-[rgb(var(--state-warning-fg))]">{l.checkIn ? t('attendance.phone.lateAt', { time: l.checkIn }) : t('attendance.status.late')}</span>
        if (l.status === 'half_day') return l.leave?.durationType === 'half_day_am' ? t('attendance.phone.halfMorning') : l.leave?.durationType === 'half_day_pm' ? t('attendance.phone.halfAfternoon') : t('attendance.status.half_day')
        return l.checkIn ? t('attendance.phone.day.inAt', { time: l.checkIn }) : t('attendance.phone.day.in')
      case 'notIn':
        return t('attendance.phone.day.notIn')
      case 'leave':
        return t('attendance.status.on_leave')
      case 'unmarked':
        return t(jobKey(l.row.staff.role), { defaultValue: l.row.staff.role })
    }
  }
  const pill = (l: RegisterLine) => {
    const s = dayStatusOf(l)
    if (s === 'notIn') return <StatusWord tone="danger" label={t('attendance.phone.day.notInPill')} />
    if (s === 'leave') return <StatusWord tone="warning" label={t('attendance.phone.leave')} />
    return undefined
  }

  const take = () => void navigate({ to: '/attendance', search: mark })
  const thisMonth = () => void navigate({ to: '/attendance', search: { mode: 'month' } })
  const retry = () => {
    if (config.isError) void config.refetch()
    roster.refetch()
    void att.refetch()
    if (!inWindow) void monthLeave.refetch()
  }
  const toolbar = (
    <ListToolbar
      listName={listName}
      search={search.q ?? ''}
      onSearch={(text) => set({ q: text || undefined })}
      debounceMs={0}
      minChars={1}
      chips={filters.chips}
      onRemoveChip={filters.remove}
      onOpenFilters={filters.openSheet}
    />
  )
  const list =
    lines.length === 0 ? (
      <EmptyState size="card" title={t('staffList.empty.none')} />
    ) : desktop && !day ? (
      // No register saved: no one is in or out yet, so the desktop list says so rather than list everyone unmarked.
      <EmptyState
        size="card"
        title={date === today ? t('attendance.desktop.noneToday') : t('attendance.desktop.noneOn', { day: dayName })}
      />
    ) : rows.length === 0 ? (
      <ListFilterEmpty listName={listName} onClear={() => set({ q: undefined, filters: undefined })} />
    ) : (
      <GroupedList header={header}>
        {rows.map((l) => (
          <MobileCardRow
            key={l.row.id}
            leading={<StaffAvatar decorative name={l.row.name} size="md" staffId={l.row.id} photoUrl={l.row.staff.photoUrl} />}
            title={l.row.name}
            meta={meta(l)}
            trailing={pill(l)}
            {...push({ to: '/attendance', search: mark })}
          />
        ))}
      </GroupedList>
    )
  const sheet = (
    <FilterSheet
      open={filters.open}
      onClose={filters.closeSheet}
      sections={filters.sections}
      value={filters.value}
      onApply={filters.apply}
      resultCount={(draft) => filters.filter(scoped, draft).length}
    />
  )

  if (desktop) {
    return (
      <div className="flex flex-col gap-5 p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="title-1 m-0 text-[rgb(var(--text-primary))]">{title}</h1>
          <span className="flex-1" />
          <Button variant="outline" onClick={thisMonth}>
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            {t('attendanceMonth.thisMonth')}
          </Button>
          {!day && lines.length > 0 && !loading && !failed && <Button onClick={take}>{t('attendance.phone.take')}</Button>}
        </div>
        <div className="max-w-2xl">{toolbar}</div>
        <div className="max-w-2xl">
          {failed ? (
            <ErrorState size="card" title={t('staffList.error')} action={<Button variant="secondary" onClick={retry}>{t('attendance.desktop.retry')}</Button>} />
          ) : loading ? (
            <p role="status" aria-busy="true" className="text-sm text-[rgb(var(--text-secondary))]">{t('attendance.desktop.loading')}</p>
          ) : (
            list
          )}
        </div>
        {sheet}
      </div>
    )
  }

  return (
    <MobilePageFrame
      chrome="root"
      title={title}
      accessory={toolbar}
      trailing={
        <Button variant="ghost" size="icon" aria-label={t('attendanceMonth.thisMonth')} onClick={thisMonth}>
          <CalendarDays className="h-5 w-5" aria-hidden="true" />
        </Button>
      }
      state={failed ? 'error' : loading ? 'loading' : 'ready'}
      onRetry={retry}
      errorTitle={t('staffList.error')}
    >
      <OfflineFresh asOf={att.dataUpdatedAt || null} className="m-0 mb-3 px-4" />
      {!day && lines.length > 0 && (
        <Button size="lg" className="mb-4 w-full" onClick={take}>
          {t('attendance.phone.take')}
        </Button>
      )}
      {list}
      {sheet}
    </MobilePageFrame>
  )
}
