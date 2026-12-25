/**
 * People › Attendance (/people/attendance?date&q): staff attendance (hajiri)
 * for one day. Only while the school has it on (Settings › school ›
 * Attendance, a school admin's switch); otherwise this page says so.
 *
 * Everyone on staff gets a line: Present · Late · Half day · Absent · On leave.
 * Nothing saved yet → approved leave proposes On leave (Half day for a half
 * day), everyone else Present, shown as not saved. Save sends the whole day
 * (PUT /schools/:id/staff-attendance/:date). The strip above shows which days
 * of the month were marked.
 */
import type { StaffAttendanceStatus } from '@aibrains/shared-types'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, ClipboardCheck } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { Button, InlineAlert, NoAccess, PulseBand, PulseSection, SearchPill, StickySaveBar, cn, type PulseTone } from '@edforge/ui'
import { Input } from '@edforge/ui/forms'
import { useActiveSchoolId } from '../stores/app.store'
import { usePeopleRoster, useSchoolConfig, useSchoolDays, useSchoolLeave, useStaffAttendance } from '../hooks/usePeopleData'
import {
  ATTENDANCE_STATUSES,
  ATTENDANCE_TONE,
  addDays,
  buildRegister,
  calendarKindOf,
  dayNumber,
  registerCounts,
  schoolMonthOf,
  weekdayOf,
  type AttendanceSearch,
  type RegisterLine,
} from '../lib/people'
import { PersonCell, Tile } from '../components/people-ui/parts'
import { Segmented } from '../components/people-ui/choices'
import { useIsPhone } from '@edforge/ui'
import { PhoneAttendance } from './phone/PhoneAttendance'
import { PortraitAttendance } from './phone/PortraitAttendance'
import { useSaveStaffDay } from '../hooks/useSaveStaffDay'
import { useConfirm } from '../components/people-ui/confirm'
import { useFeature } from '@edforge/api-client/features'
import AttendanceDayPage from './attendance-day'
import AttendanceMonthPage from './attendance-month'
import AttendanceGatePage from './attendance-gate'
import { OfflineFresh } from '../components/people-ui/OfflineFresh'

const PULSE: Record<(typeof ATTENDANCE_TONE)[StaffAttendanceStatus], PulseTone> = { neutral: 'blue', warning: 'gold', danger: 'red' }

function DesktopAttendance() {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as AttendanceSearch
  const schoolId = useActiveSchoolId()
  const isLead = useIsSchoolLead(schoolId)
  const isAdmin = useIsTenantAdmin()
  const { today, calendar, format } = useSchoolDate()
  const date = search.date && search.date <= today ? search.date : today
  const month = useMemo(() => schoolMonthOf(date, calendarKindOf(calendar)), [date, calendar])
  const schoolDays = useSchoolDays(schoolId)
  const config = useSchoolConfig(schoolId)
  const enabled = config.data?.features?.staffAttendance === true
  // The register shows the staff and the month's leave: no leave window around today, classrooms or accounts.
  const roster = usePeopleRoster(schoolId, {})
  const leave = useSchoolLeave(schoolId, month.from, month.to, enabled && isLead)
  const att = useStaffAttendance(schoolId, month.from, month.to, enabled && isLead)
  /**
   * A save sends the whole day, so it waits for the staff, the month's leave (it
   * proposes On leave) and the days already saved. One that didn't load is
   * never "no leave" or "not saved yet".
   */
  const ready = roster.ready && !!leave.data && !!att.data
  const failed = !!roster.error || (config.isError && !config.data) || (leave.isError && !leave.data) || (att.isError && !att.data)
  const retry = () => {
    if (config.isError) void config.refetch()
    roster.refetch()
    void leave.refetch()
    void att.refetch()
  }
  const savedDay = att.data?.days.find((d) => d.date === date)
  const { save: saveDay, saving } = useSaveStaffDay(schoolId, date, savedDay, att.refetch)
  const base = useMemo(() => buildRegister(roster.rows, leave.data?.items ?? [], savedDay, date), [roster.rows, leave.data, savedDay, date])
  const [lines, setLines] = useState<RegisterLine[]>(base)
  const [dirty, setDirty] = useState(false)
  useEffect(() => {
    setLines(base)
    setDirty(false)
  }, [base])

  const set = (patch: Partial<AttendanceSearch>) => void navigate({ to: '/attendance', search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }), replace: true })
  const { ask, sheet: confirmSheet } = useConfirm()
  /** Another day; asks first when this day has marks not saved yet (they'd be dropped). */
  const goTo = async (next: string | undefined) => {
    if (dirty && !(await ask({ title: t('attendance.discardTitle', { date: format(date, 'monthDay') }), body: t('attendance.discardBody'), confirmLabel: t('common.phone.discard'), cancelLabel: t('common.phone.keepEditing'), tone: 'danger' }))) return
    set({ date: next })
  }
  // The browser warns on reload or close while marks aren't saved (as Add and Edit staff do).
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  const change = (id: string, patch: Partial<RegisterLine>) => {
    setLines((prev) => prev.map((l) => (l.row.id === id ? { ...l, ...patch } : l)))
    setDirty(true)
  }
  const n = (v: number) => localDigits(v, i18n.language)
  const counts = registerCounts(lines)
  const open = new Set(schoolDays)
  const closed = !open.has(weekdayOf(date))
  const marked = new Set((att.data?.days ?? []).map((d) => d.date))
  const text = search.q?.trim().toLowerCase()
  const shown = text ? lines.filter((l) => l.row.name.toLowerCase().includes(text)) : lines

  const save = async () => {
    if ((await saveDay(lines)) === 'saved') setDirty(false)
  }

  if (!schoolId) return null
  if (!isLead) {
    return (
      <NoAccess page={t('attendance.title')} title={t('attendance.noAccess')} who={t('attendance.leadsOnly')} />
    )
  }
  if (config.isSuccess && !enabled) {
    return (
      <div className="flex flex-col gap-5 p-6">
        <h1 className="sr-only">{t('attendance.title')}</h1>
        <section className="flex flex-col items-center gap-4 rounded-2xl bg-[rgb(var(--background-primary))] px-8 py-14 text-center">
          <Tile tone="people" size="lg"><ClipboardCheck /></Tile>
          <h2 className="text-xl font-bold text-[rgb(var(--text-primary))]">{t('attendance.off.title')}</h2>
          <p className="max-w-md text-sm text-[rgb(var(--text-secondary))]">{t('attendance.off.body')}</p>
          {isAdmin ? (
            <a className="font-semibold text-[rgb(var(--tint-ink))] hover:underline" href={'/settings/school#attendance'}>{t('attendance.off.turnOn')}</a>
          ) : (
            <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('attendance.off.askAdmin')}</p>
          )}
        </section>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 p-6 pb-28">
      <h1 className="sr-only">{t('attendance.title')}</h1>
      <PulseBand
        label={t('attendance.band')}
        head={
          <span className="flex items-center gap-1">
            <button type="button" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[rgb(var(--background-tertiary))]" aria-label={t('attendance.prevDay')} onClick={() => void goTo(addDays(date, -1))}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <b className="min-w-48 text-center text-base text-[rgb(var(--text-primary))]" aria-live="polite">{format(date, 'weekday')}</b>
            <button type="button" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[rgb(var(--background-tertiary))] disabled:opacity-40" aria-label={t('attendance.nextDay')} disabled={date >= today} onClick={() => void goTo(addDays(date, 1))}>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
            {date !== today && <button type="button" className="ml-1 text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={() => void goTo(undefined)}>{t('attendance.today')}</button>}
          </span>
        }
        lead={
          <div className="overflow-x-auto px-5 py-3">
            <div className="grid min-w-176 gap-1" style={{ gridTemplateColumns: `repeat(${month.days.length}, minmax(0, 1fr))` }} role="group" aria-label={t('attendance.strip')}>
              {month.days.map((d) => {
                const off = !open.has(weekdayOf(d))
                const future = d > today
                const done = marked.has(d)
                const label = off ? t('attendance.dayOff', { date: format(d, 'monthDay') }) : !att.data ? format(d, 'monthDay') : t(done ? 'attendance.dayMarked' : 'attendance.dayNotMarked', { date: format(d, 'monthDay') })
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={off || future}
                    aria-pressed={d === date}
                    aria-label={label}
                    onClick={() => void (d !== date && goTo(d === today ? undefined : d))}
                    className={cn(
                      'flex flex-col items-center gap-1 rounded-lg py-1.5 text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] disabled:cursor-default',
                      off ? 'bg-[rgb(var(--background-tertiary)/0.7)] text-[rgb(var(--text-tertiary))]' : 'hover:bg-[rgb(var(--background-tertiary)/0.6)]',
                      d === date && 'bg-[rgb(var(--area-people-soft))] font-bold text-[rgb(var(--area-people-ink))] hover:bg-[rgb(var(--area-people-soft))]',
                      future && 'opacity-40',
                    )}
                  >
                    <i className={cn('block h-2.5 w-2.5 rounded-full', done ? 'bg-[rgb(var(--state-success-border))]' : off || future || !att.data ? 'bg-transparent' : 'shadow-[inset_0_0_0_1.5px_rgb(var(--state-warning-border))]')} aria-hidden="true" />
                    {localDigits(dayNumber(d, month.kind), i18n.language)}
                  </button>
                )
              })}
            </div>
          </div>
        }
      >
        {ATTENDANCE_STATUSES.map((s) => (
          <PulseSection key={s} tone={PULSE[ATTENDANCE_TONE[s]]} label={t(`attendance.status.${s}`)} value={ready ? n(counts[s]) : '—'} />
        ))}
      </PulseBand>

      <OfflineFresh asOf={att.dataUpdatedAt || null} />
      {closed && <InlineAlert variant="info">{t('attendance.closed')}</InlineAlert>}
      {!att.data ? null : savedDay ? (
        <p className="text-sm text-[rgb(var(--text-secondary))]">{t('attendance.markedBy', { name: savedDay.markedByName ?? t('peopleOverview.latest.anAdmin'), when: format(savedDay.markedAt, 'monthDay') })}</p>
      ) : (
        <p className="text-sm font-semibold text-[rgb(var(--state-warning-fg))]">{t('attendance.notMarked')}</p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <SearchPill className="w-full sm:w-72" value={search.q ?? ''} onChange={(q) => set({ q: q || undefined })} placeholder={t('attendance.search')} />
        <Button variant="outline" size="sm" className="ml-auto" disabled={!ready} onClick={() => { setLines((prev) => prev.map((l) => (l.leave ? l : { ...l, status: 'present' }))); setDirty(true) }}>
          {t('attendance.allPresent')}
        </Button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
        <ul className="divide-y divide-[rgb(var(--border-secondary))]" aria-label={t('attendance.register')}>
          {ready && shown.map((l) => (
            <li key={l.row.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1 basis-56"><PersonCell row={l.row} /></span>
              <Segmented
                label={t('attendance.for', { name: l.row.name })}
                value={l.status}
                options={ATTENDANCE_STATUSES.map((s) => ({ value: s, label: t(`attendance.status.${s}`) }))}
                onChange={(s) => change(l.row.id, { status: s })}
              />
              {(l.status === 'present' || l.status === 'late') && (
                <Input type="time" aria-label={t('attendance.checkIn', { name: l.row.name })} className="w-32" value={l.checkIn ?? ''} onChange={(e) => change(l.row.id, { checkIn: e.target.value || undefined })} />
              )}
              <span className={cn('w-28 text-xs', l.saved ? 'text-[rgb(var(--text-tertiary))]' : 'text-[rgb(var(--state-warning-fg))]')}>
                {l.leave && !l.saved ? t('attendance.fromLeave') : l.saved ? t('attendance.savedTag') : t('attendance.notSavedTag')}
              </span>
            </li>
          ))}
          {failed && !ready ? (
            <li role="alert" className="flex flex-col items-center gap-3 px-4 py-10 text-center text-sm text-[rgb(var(--text-secondary))]">
              {t('attendance.desktop.failed')}
              <Button variant="outline" size="sm" onClick={retry}>{t('attendance.desktop.retry')}</Button>
            </li>
          ) : !ready ? (
            <li role="status" className="px-4 py-10 text-center text-sm text-[rgb(var(--text-secondary))]">{t('staffList.loading')}</li>
          ) : shown.length === 0 && (
            <li className="px-4 py-10 text-center text-sm text-[rgb(var(--text-secondary))]">{text ? t('staffList.empty.searched', { q: search.q?.trim() }) : t('staffList.empty.none')}</li>
          )}
        </ul>
      </div>

      <StickySaveBar
        layout="inline"
        status={dirty ? t('attendance.unsaved') : undefined}
        statusTone="warning"
        primary={{ label: t('attendance.save', { date: format(date, 'monthDay') }), onPress: () => void save(), busy: saving, disabled: !ready || lines.length === 0 }}
      />
      {confirmSheet}
    </div>
  )
}

/**
 * On every device (S2-16) the address is the day list and `?mode=mark` the
 * register (#756 D6).
 */
export default function AttendancePage() {
  const phone = useIsPhone()
  const v2 = useFeature('v2Frame')
  const { mode, view } = useSearch({ strict: false }) as AttendanceSearch
  // The v2 frame has one screen for the day on every device: the roll by faces.
  if (v2) return view === 'gate' ? <AttendanceGatePage /> : view === 'month' ? <AttendanceMonthPage /> : <AttendanceDayPage />
  if (!phone) return mode === 'mark' ? <DesktopAttendance /> : <PortraitAttendance frame="desktop" />
  return mode === 'mark' ? <PhoneAttendance /> : <PortraitAttendance />
}
