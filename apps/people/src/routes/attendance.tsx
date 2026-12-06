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
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, ClipboardCheck } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { Button, InlineAlert, PulseBand, PulseSection, SearchPill, cn, type PulseTone } from '@edforge/ui'
import { Input } from '@edforge/ui/forms'
import { useActiveSchoolId } from '../stores/app.store'
import { useMarkStaffAttendance, usePeopleRoster, useSchoolConfig, useSchoolDays, useSchoolLeave, useStaffAttendance } from '../hooks/usePeopleData'
import { readApiError } from '@edforge/api-client/errors'
import { parseApiError } from '../services/people.service'
import {
  ATTENDANCE_STATUSES,
  ATTENDANCE_TONE,
  STAFF_ATTENDANCE_VERSION_CONFLICT,
  addDays,
  buildRegister,
  calendarKindOf,
  dayNumber,
  registerCounts,
  schoolMonthOf,
  toEntries,
  weekdayOf,
  type AttendanceSearch,
  type RegisterLine,
  type StaffAttendanceStatus,
} from '../lib/people'
import { PersonCell, Tile } from '../components/people-ui/parts'
import { Segmented } from '../components/people-ui/choices'
import { useIsPhone, useIsPhonePortrait } from '@edforge/ui'
import { PhoneAttendance } from './phone/PhoneAttendance'
import { PortraitAttendance } from './phone/PortraitAttendance'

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
  const roster = usePeopleRoster(schoolId)
  const leave = useSchoolLeave(schoolId, month.from, month.to, enabled && isLead)
  const att = useStaffAttendance(schoolId, month.from, month.to, enabled && isLead)
  const mark = useMarkStaffAttendance(schoolId ?? '')
  const savedDay = att.data?.days.find((d) => d.date === date)
  const base = useMemo(() => buildRegister(roster.rows, leave.data?.items ?? [], savedDay, date), [roster.rows, leave.data, savedDay, date])
  const [lines, setLines] = useState<RegisterLine[]>(base)
  const [dirty, setDirty] = useState(false)
  useEffect(() => {
    setLines(base)
    setDirty(false)
  }, [base])

  const set = (patch: Partial<AttendanceSearch>) => void navigate({ to: '/attendance', search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }), replace: true })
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
    try {
      await mark.mutateAsync({ date, entries: toEntries(lines), expectedVersion: savedDay?.version })
      setDirty(false)
      toast.success(t('attendance.saved', { date: format(date, 'medium') }))
    } catch (err) {
      const parsed = parseApiError(err)
      if (readApiError(err).status === 409 && parsed.code === STAFF_ATTENDANCE_VERSION_CONFLICT) {
        // Someone saved this day after it was read: show their register.
        toast.error(t('attendance.conflict'))
        void att.refetch()
        return
      }
      toast.error(parsed.message)
    }
  }

  if (!schoolId) return null
  if (!isLead) {
    return (
      <div className="p-6">
        <h1 className="sr-only">{t('attendance.title')}</h1>
        <InlineAlert variant="info">{t('attendance.leadsOnly')}</InlineAlert>
      </div>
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
            <a className="font-semibold text-[rgb(var(--tint-ink))] hover:underline" href={'/settings/school/attendance'}>{t('attendance.off.turnOn')}</a>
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
            <button type="button" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[rgb(var(--background-tertiary))]" aria-label={t('attendance.prevDay')} onClick={() => set({ date: addDays(date, -1) })}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <b className="min-w-48 text-center text-base text-[rgb(var(--text-primary))]" aria-live="polite">{format(date, 'weekday')}</b>
            <button type="button" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[rgb(var(--background-tertiary))] disabled:opacity-40" aria-label={t('attendance.nextDay')} disabled={date >= today} onClick={() => set({ date: addDays(date, 1) })}>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
            {date !== today && <button type="button" className="ml-1 text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={() => set({ date: undefined })}>{t('attendance.today')}</button>}
          </span>
        }
        lead={
          <div className="overflow-x-auto px-5 py-3">
            <div className="grid min-w-176 gap-1" style={{ gridTemplateColumns: `repeat(${month.days.length}, minmax(0, 1fr))` }} role="group" aria-label={t('attendance.strip')}>
              {month.days.map((d) => {
                const off = !open.has(weekdayOf(d))
                const future = d > today
                const done = marked.has(d)
                const label = off ? t('attendance.dayOff', { date: format(d, 'monthDay') }) : t(done ? 'attendance.dayMarked' : 'attendance.dayNotMarked', { date: format(d, 'monthDay') })
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={off || future}
                    aria-pressed={d === date}
                    aria-label={label}
                    onClick={() => set({ date: d === today ? undefined : d })}
                    className={cn(
                      'flex flex-col items-center gap-1 rounded-lg py-1.5 text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] disabled:cursor-default',
                      off ? 'bg-[rgb(var(--background-tertiary)/0.7)] text-[rgb(var(--text-tertiary))]' : 'hover:bg-[rgb(var(--background-tertiary)/0.6)]',
                      d === date && 'bg-[rgb(var(--area-people-soft))] font-bold text-[rgb(var(--area-people-ink))] hover:bg-[rgb(var(--area-people-soft))]',
                      future && 'opacity-40',
                    )}
                  >
                    <i className={cn('block h-2.5 w-2.5 rounded-full', done ? 'bg-[rgb(var(--state-success-border))]' : off || future ? 'bg-transparent' : 'shadow-[inset_0_0_0_1.5px_rgb(var(--state-warning-border))]')} aria-hidden="true" />
                    {localDigits(dayNumber(d, month.kind), i18n.language)}
                  </button>
                )
              })}
            </div>
          </div>
        }
      >
        {ATTENDANCE_STATUSES.map((s) => (
          <PulseSection key={s} tone={PULSE[ATTENDANCE_TONE[s]]} label={t(`attendance.status.${s}`)} value={roster.ready ? n(counts[s]) : '—'} />
        ))}
      </PulseBand>

      {closed && <InlineAlert variant="info">{t('attendance.closed')}</InlineAlert>}
      {savedDay ? (
        <p className="text-sm text-[rgb(var(--text-secondary))]">{t('attendance.markedBy', { name: savedDay.markedByName ?? t('peopleOverview.latest.anAdmin'), when: format(savedDay.markedAt, 'monthDay') })}</p>
      ) : (
        <p className="text-sm font-semibold text-[rgb(var(--state-warning-fg))]">{t('attendance.notMarked')}</p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <SearchPill className="w-72 max-w-full" value={search.q ?? ''} onChange={(q) => set({ q: q || undefined })} placeholder={t('leaveBoard.search')} />
        <Button variant="outline" size="sm" className="ml-auto" onClick={() => { setLines((prev) => prev.map((l) => (l.leave ? l : { ...l, status: 'present' }))); setDirty(true) }}>
          {t('attendance.allPresent')}
        </Button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
        <ul className="divide-y divide-[rgb(var(--border-secondary))]" aria-label={t('attendance.register')}>
          {shown.map((l) => (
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
          {shown.length === 0 && <li className="px-4 py-10 text-center text-sm text-[rgb(var(--text-secondary))]">{t('leaveBoard.empty.filtered')}</li>}
        </ul>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-secondary)/0.95)] px-6 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-screen-2xl items-center justify-end gap-3">
          {dirty && <span className="mr-auto text-sm font-semibold text-[rgb(var(--state-warning-fg))]" role="status">{t('attendance.unsaved')}</span>}
          <Button onClick={() => void save()} isLoading={mark.isPending} disabled={!roster.ready || lines.length === 0}>
            {t('attendance.save', { date: format(date, 'monthDay') })}
          </Button>
        </div>
      </div>
    </div>
  )
}

/**
 * On a phone held upright, and on a tablet or desktop (S2-16), the address is
 * the day list and `?mode=mark` the register (#756 D6). A phone on its side
 * keeps the register at both, as before.
 */
export default function AttendancePage() {
  const phone = useIsPhone()
  const portrait = useIsPhonePortrait()
  const { mode } = useSearch({ strict: false }) as AttendanceSearch
  if (!phone) return mode === 'mark' ? <DesktopAttendance /> : <PortraitAttendance frame="desktop" />
  return portrait && mode !== 'mark' ? <PortraitAttendance /> : <PhoneAttendance />
}
