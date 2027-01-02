/**
 * Staff attendance by faces (/people/attendance?date): screen
 * people-attendance-staff-attendance-day, built on the shared RollCall card.
 *
 * Everyone is in unless the leader says otherwise, so a normal morning is one
 * tap on Save. A tap puts a face in Not here, Came in there records Late with
 * the time, and approved leave is off the roll, named in one line. Save sends
 * the whole day over what the server holds (`lib/staff-day-queue`), so a mark
 * someone else saved for a person this leader did not touch is kept; offline
 * the day waits on this device. A saved day has no save bar until a mark
 * changes.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { CalendarDays, CalendarOff, ChevronRight } from 'lucide-react'
import type { StaffAttendanceDayDto } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { useSchoolDate, useSchoolSettings, periodClockLabel } from '@edforge/date-utils'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { discardSave, retrySave } from '@edforge/api-client/save-queue'
import { useWaitingSaves } from '@edforge/config/waiting-saves'
import { useFramePage } from '@edforge/config/dock-place'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NoAccess,
  PageActions,
  PageHero,
  useHigToast,
  useIsPhone,
  useMediaQuery,
  useOnlineStatus,
  cn,
  type AttendanceMarkChange,
  type AttendanceRollEntry,
} from '@edforge/ui'
import { RollCall } from '@edforge/ui/components/attendance/RollCall'
import { toast } from 'sonner'
import { useActiveSchoolId } from '../stores/app.store'
import { showErrorToast } from '../lib/requestIdToast'
import { isAttendanceConflict } from '../hooks/useSaveStaffDay'
import {
  useMarkStaffAttendance,
  usePeopleRoster,
  useSchoolClosed,
  useSchoolClosedDays,
  useSchoolConfig,
  useSchoolDays,
  useSchoolLeave,
  useStaffAttendance,
  useStaffDayWritten,
} from '../hooks/usePeopleData'
import { useConfirm } from '../components/people-ui/confirm'
import { OfflineFresh } from '../components/people-ui/OfflineFresh'
import { TileButton } from '../components/people-ui/kit'
import { addDays, buildRegister, clockIn, weekdayOf, type AttendanceSearch, type RegisterLine } from '../lib/people'
import { changedIds, rollCounts, dayEntries, isOffRoll, markedLine, mergeDay, type DayMark } from '../lib/people/attendance-day'
import { keepStaffDay, keptStaffDay, sendStaffDay } from '../lib/staff-day-queue'
import { parseApiError } from '../services/people.service'

// The roll card takes instants; a check-in is a wall-clock time at the school, so both sides are read in UTC.
const instant = (clock: string) => `2000-01-01T${clock}:00Z`
const clockOf = (at: string) => at.slice(11, 16)

export default function AttendanceDayPage() {
  const schoolId = useActiveSchoolId()
  const isLead = useIsSchoolLead(schoolId)
  const { t } = useTranslation('people')
  const { today } = useSchoolDate()
  const search = useSearch({ strict: false }) as AttendanceSearch
  const date = search.date && search.date <= today ? search.date : today
  if (!schoolId) return null
  if (!isLead) return <NoAccess page={t('attendance.title')} title={t('attendance.noAccess')} who={t('attendance.leadsOnly')} />
  return <Day key={`${schoolId}:${date}`} schoolId={schoolId} date={date} today={today} />
}

/** The frame's page margins, where the page draws its own head. */
function FrameMargins() {
  useFramePage()
  return null
}

/**
 * What the shell's frame needs to know by hand: a phone draws this place's
 * title and school (kit `schoolLine`), and on a phone or an iPad the save bar
 * takes the dock's place while it is up (BB-2). The way out is the bar's own.
 */
function Chrome({ title, phone, barUp }: { title: string; phone: boolean; barUp: boolean }) {
  useLayoutEffect(() => {
    if (!phone && !barUp) return
    return publishPhoneChrome({ title, hideTabBar: barUp, ...(phone && { chrome: 'root' as const }) }).release
  }, [title, phone, barUp])
  return null
}

function Day({ schoolId, date, today }: { schoolId: string; date: string; today: string }) {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const written = useStaffDayWritten(schoolId)
  const restore = useMarkStaffAttendance(schoolId)
  const { format } = useSchoolDate()
  const timeZone = useSchoolSettings()?.timezone
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)') || phone
  const online = useOnlineStatus()
  const showToast = useHigToast()
  const isAdmin = useIsTenantAdmin()
  const past = date < today

  const config = useSchoolConfig(schoolId)
  const enabled = config.data?.features?.staffAttendance === true
  const roster = usePeopleRoster(schoolId, {})
  const leave = useSchoolLeave(schoolId, date, date, enabled)
  const attendance = useStaffAttendance(schoolId, date, date, enabled)
  const savedDay = attendance.data?.days.find((d) => d.date === date)

  // What waits on this device for this day lies over what the server holds.
  useWaitingSaves() // draws the page again when the queue changes
  const kept = keptStaffDay(schoolId, date)
  const refused = kept?.status === 'parked' ? kept : undefined
  const shownDay = useMemo<StaffAttendanceDayDto | undefined>(() => {
    if (!kept) return savedDay
    const { entries, changed } = kept.payload
    return { schoolId, date, markedBy: '', markedAt: '', version: 0, ...savedDay, entries: mergeDay(entries, changed, savedDay?.entries ?? []) }
  }, [kept, savedDay, schoolId, date])
  const hadKept = !!kept
  const [sentFrom, setSentFrom] = useState(false)
  const refetchDay = attendance.refetch
  useEffect(() => {
    if (hadKept) setSentFrom(true)
    else if (sentFrom) {
      setSentFrom(false)
      void refetchDay()
    }
  }, [hadKept, sentFrom, refetchDay])

  const base = useMemo(() => buildRegister(roster.rows, leave.data?.items ?? [], shownDay, date), [roster.rows, leave.data, shownDay, date])
  const [marks, setMarks] = useState<ReadonlyMap<string, DayMark>>(() => new Map())
  const lines = useMemo(() => base.map((l) => markedLine(l, marks)), [base, marks])
  const changed = useMemo(() => changedIds(base, marks), [base, marks])
  const dirty = changed.length > 0
  const counts = rollCounts(lines)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState<string>()

  const ready = config.isSuccess && roster.ready && !leave.isPending && !attendance.isPending
  const unread =
    (config.isError && !config.data) || (!!roster.error && !roster.rows.length) || (leave.isError && !leave.data) || (attendance.isError && !attendance.data)

  const closed = useSchoolClosed(schoolId, date)
  const shut = closed && ready && !shownDay
  const openDays = useSchoolDays(schoolId)
  const closedAhead = useSchoolClosedDays(schoolId, addDays(date, 1), addDays(date, 30), shut)
  const nextDay = shut ? Array.from({ length: 30 }, (_, i) => addDays(date, i + 1)).find((d) => openDays.includes(weekdayOf(d)) && !closedAhead.has(d)) : undefined

  // A day counts as saved when everyone on the roll has a stored mark: a Mark in from the staff list alone does not.
  const stored = !!shownDay && base.every((l) => l.saved || isOffRoll(l))
  const saved = stored && !dirty && !failed && !refused
  const barUp = ready && !unread && !shut && lines.length > 0 && !saved && (!kept || !!refused || dirty)

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const { ask, sheet: confirmSheet } = useConfirm()
  const cancel = useCallback(async () => {
    if (dirty && !(await ask({ title: t('attendanceDay.discardTitle'), body: t('attendanceDay.discardBody'), confirmLabel: t('attendanceDay.discard'), cancelLabel: t('attendanceDay.keep'), tone: 'danger' }))) return
    if (window.history.length > 1) window.history.back()
    else void navigate({ to: '/staff' })
  }, [dirty, ask, t, navigate])

  const openMonth = async () => {
    if (dirty && !(await ask({ title: t('attendanceDay.discardTitle'), body: t('attendanceDay.discardBody'), confirmLabel: t('attendanceDay.discard'), cancelLabel: t('attendanceDay.keep'), tone: 'danger' }))) return
    void navigate({ to: '/attendance', search: { view: 'month' } })
  }

  const mark = useCallback(
    (change: AttendanceMarkChange) => {
      const d = change.attendanceEventCategoryDescriptor
      const was = base.find((l) => l.row.id === change.personId)
      if (!was) return
      // Back to in restores what was stored for them (a half day, a check-in time).
      const here: DayMark = was.status === 'half_day' ? { status: 'half_day' } : { status: 'present', ...(was.status === 'present' && { checkIn: was.checkIn }) }
      const next: DayMark =
        d === 'Unexcused Absence'
          ? { status: 'absent' }
          : d === 'Tardy'
            ? // On a day that has passed, the time now is not when they came in.
              { status: 'late', checkIn: was.status === 'late' ? was.checkIn : past || !change.arrivalTime ? undefined : clockOf(change.arrivalTime) }
            : here
      setFailed(undefined)
      setMarks((m) => new Map(m).set(change.personId, next))
    },
    [base, past],
  )

  const entries = useMemo<AttendanceRollEntry[]>(
    () =>
      lines
        .filter((l) => !isOffRoll(l))
        .map((l) => ({
          personId: l.row.id,
          name: l.row.name,
          firstName: l.row.staff.firstName || l.row.name,
          personKind: 'staff',
          photoUrl: l.row.staff.photoUrl,
          uniqueId: l.row.staff.staffUniqueId,
          attendanceEventCategoryDescriptor: l.status === 'absent' ? 'Unexcused Absence' : l.status === 'late' ? 'Tardy' : 'In Attendance',
          arrivalTime: l.status === 'late' && l.checkIn ? instant(l.checkIn) : null,
          note: l.status === 'half_day' ? t('attendanceDay.halfDay') : undefined,
        })),
    [lines, t],
  )

  const list = useMemo(() => new Intl.ListFormat(i18n.language, { style: 'short', type: 'unit' }), [i18n.language])
  const weekday = (d: string) => new Intl.DateTimeFormat(i18n.language, { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))
  // "Wednesday, Feb 10, 2027": the design's short month, in the school's calendar.
  const dated = (d: string, style: 'medium' | 'monthDay' = 'medium') => `${weekday(d)}, ${format(d, style)}`
  const awayWords = (l: RegisterLine): string => {
    const name = l.row.name
    const end = l.leave?.endDate.slice(0, 10)
    if (end && end > date) return t('attendanceDay.until', { name, until: end <= addDays(date, 6) ? weekday(end) : format(end, 'monthDay') })
    if (l.leave?.durationType === 'half_day_am') return past ? name : t('attendanceDay.morning', { name })
    if (l.leave?.durationType === 'half_day_pm') return past ? name : t('attendanceDay.afternoon', { name })
    return past ? name : t('attendanceDay.today', { name })
  }
  const away = lines.filter(isOffRoll).map(awayWords)

  const byName = (day: StaffAttendanceDayDto) => {
    const row = roster.rows.find((r) => r.staff.userId === day.markedBy)
    // The stored name can be a sign-in name or address: those are never shown.
    return row?.name ?? (day.markedByName && !day.markedByName.includes('@') ? day.markedByName : t('attendanceDay.anAdmin'))
  }

  const save = async () => {
    if (saving) return
    const payload = {
      schoolId,
      date,
      entries: dayEntries(base, marks),
      changed: [...new Set([...(kept?.payload.changed ?? []), ...changed])],
    }
    const label = `${t('attendance.title')}, ${format(date, 'monthDay')}`
    setFailed(undefined)
    if (!online) {
      keepStaffDay(payload, label)
      setMarks(new Map())
      showToast({ message: t('attendanceDay.keptToast') })
      return
    }
    setSaving(true)
    const before = savedDay?.entries ?? []
    try {
      const day = await sendStaffDay(payload)
      if (kept) discardSave(kept.id)
      written(day)
      setMarks(new Map())
      const n = rollCounts(buildRegister(roster.rows, leave.data?.items ?? [], day, date))
      const parts = [
        t('attendanceDay.partIn', { n: n.in }),
        n.absent > 0 && t('attendanceDay.partAbsent', { n: n.absent }),
        n.late > 0 && t('attendanceDay.partLate', { n: n.late }),
        n.onLeave > 0 && t('attendanceDay.partLeave', { n: n.onLeave }),
      ].filter(Boolean)
      showToast({
        message: t('attendanceDay.savedToast', { parts: list.format(parts as string[]) }),
        // A first save has nothing to go back to: the server cannot hold an empty day.
        onUndo: before.length
          ? () =>
              void restore.mutateAsync({ date, entries: before, expectedVersion: day.version }).catch((err) => showErrorToast(t('attendanceDay.undoFailed'), err))
          : undefined,
      })
    } catch (err) {
      if (isAttendanceConflict(err)) {
        showErrorToast(t('attendance.conflict'), err)
        void refetchDay()
      } else if (!navigator.onLine) {
        keepStaffDay(payload, label)
        setMarks(new Map())
        toast.message(t('attendanceDay.keptToast'))
      } else {
        setFailed(parseApiError(err).message)
      }
    } finally {
      setSaving(false)
    }
  }

  const title = t('attendance.title')
  const day = dated(date)
  const sub =
    saved && !kept && savedDay
      ? past
        ? t('attendanceDay.savedOn', { date: day, name: byName(savedDay) })
        : t('attendanceDay.savedBy', { time: periodClockLabel(clockIn(timeZone, new Date(savedDay.markedAt)), i18n.language), name: byName(savedDay) })
      : ready && !unread && lines.length > 0
        ? t('attendanceDay.sub', { date: day, count: lines.length })
        : day

  const frame = (body: React.ReactNode) => (
    <div data-page="people-attendance-day" className={cn('flex w-full flex-col', phone && 'px-4 pt-3', !phone && touch && barUp && 'pt-10')}>
      {!phone && <FrameMargins />}
      {(phone || touch) && <Chrome title={title} phone={phone} barUp={barUp} />}
      {phone ? (
        <>
          <p className="-mt-3 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">{sub}</p>
          {enabled && (
            <a href="/people/attendance?view=month" onClick={(e) => { e.preventDefault(); void openMonth() }} className="mb-1 flex min-h-11 items-center gap-0.5 self-start text-phone-subhead text-[rgb(var(--tint-ink))]">
              {t('attendanceMonth.thisMonth')}
              <ChevronRight className="h-4.5 w-4.5" aria-hidden="true" />
            </a>
          )}
        </>
      ) : (
        <PageHero
          variant="page"
          title={title}
          description={sub}
          descriptionBelow
          menu={
            enabled && (
              <PageActions
                primary={
                  <TileButton icon={<CalendarDays />} onClick={() => void openMonth()}>
                    {t('attendanceMonth.thisMonth')}
                  </TileButton>
                }
              />
            )
          }
        />
      )}
      <div className={cn(!phone && 'mt-4')}>{body}</div>
      {confirmSheet}
    </div>
  )

  if (config.isSuccess && !enabled) {
    return frame(
      <EmptyState
        title={t('attendance.off.title')}
        description={isAdmin ? t('attendance.off.body') : `${t('attendance.off.body')} ${t('attendance.off.askAdmin')}`}
        action={
          isAdmin ? (
            <a className="font-semibold text-[rgb(var(--tint-ink))] hover:underline" href="/settings/school#attendance">
              {t('attendance.off.turnOn')}
            </a>
          ) : undefined
        }
      />,
    )
  }
  if (unread) {
    return frame(
      <ErrorState
        title={t(past ? 'attendanceDay.errorThatDay' : 'attendanceDay.error')}
        onRetry={() => {
          void config.refetch()
          roster.refetch()
          void leave.refetch()
          void refetchDay()
        }}
      />,
    )
  }
  if (!ready) return frame(<LoadingState label={t('attendance.desktop.loading')} size="page" />)
  if (shut) {
    return frame(
      <EmptyState
        icon={<CalendarOff />}
        title={t(past ? 'attendanceDay.closedThatDay' : 'attendanceDay.closedToday')}
        description={[t('attendanceDay.closedBody', { day: dated(date, 'monthDay') }), nextDay && t('attendanceDay.closedNext', { day: dated(nextDay, 'monthDay') })].filter(Boolean).join(' ')}
      />,
    )
  }
  if (lines.length === 0) return frame(<EmptyState title={t('staffList.empty.none')} />)

  const failure = failed ?? refused?.reason?.message
  return frame(
    // This screen draws the tray's count a step larger than the class roll does (kit `.tray-h span`).
    // The roll keeps a readable width on a desktop only; the head, an iPad and a state's card use the page.
    <div className={cn('[&_[data-tray-count]]:text-sm [&_[data-tray-count]]:leading-[1.55]', !touch && 'max-w-240')}>
      <OfflineFresh asOf={attendance.dataUpdatedAt || null} note={t('attendanceDay.offlineNote')} className="mb-3" />
      {kept && !refused && online && <p role="status" className="mb-3 text-phone-footnote text-[rgb(var(--text-secondary))]">{t('attendanceDay.keptLine')}</p>}
      <RollCall
        kind="everyday"
        roll={entries}
        onMark={mark}
        label={title}
        saveLabel={t('attendanceDay.save')}
        onSave={() => {
          // A refused day with no new mark is sent again as it is, over a fresh read.
          if (refused && !dirty) void retrySave(refused.id)
          else void save()
        }}
        saving={saving}
        bar={barUp}
        saveIcon={false}
        viewSwitch={false}
        viewerId={`staff-day:${schoolId}`}
        hint={false}
        trayWords={{
          fullName: true,
          title: t('attendanceRoll.notHere', { ns: 'common' }),
          hint: t('attendanceDay.trayHint'),
          word: (e) => (e.attendanceEventCategoryDescriptor === 'Tardy' && e.arrivalTime ? t('attendanceDay.lateCame', { time: periodClockLabel(clockOf(e.arrivalTime), i18n.language) }) : undefined),
        }}
        summary={
          <span className="block text-sm leading-4.5 text-[rgb(var(--text-secondary))]">
            <b className="block font-bold text-[rgb(var(--text-primary))]">{t('attendanceDay.sum', { in: counts.in, absent: counts.absent, late: counts.late })}</b>
            <small className="block text-xs leading-4.5">
              {!online ? t('attendanceDay.offlineKeeps') : counts.absent + counts.late > 0 ? t('attendanceDay.othersIn') : t('attendanceDay.allIn')}
            </small>
          </span>
        }
        leaveLine={
          away.length ? <span className="block text-sm leading-5">{t(past ? 'attendanceDay.leaveThatDay' : 'attendanceDay.leaveToday', { names: away.join(' · ') })}</span> : undefined
        }
        cameInAction={!past}
        onCancel={touch ? () => void cancel() : undefined}
        timeZone="UTC"
        now={() => new Date(instant(clockIn(timeZone)))}
        saveFail={failure ? { title: t('attendanceDay.saveFail'), detail: t('attendanceDay.saveFailKept') } : undefined}
      />
    </div>,
  )
}
