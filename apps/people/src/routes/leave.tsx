/**
 * People › Leave (/people/leave?f&day&month&sel&rec&who&q).
 *
 * A band led by the month as a strip of days (who is away each day, coloured
 * by type; waiting requests hatched), then Away today, This month and
 * Waiting. Search, the month, and Record leave; chips Waiting · Away now ·
 * Approved · Turned down · All; a row per request with inline Approve (or
 * Review when someone is already away then) and Turn down; the request or the
 * Record leave form in the quick-look slot. The school's leave is read twice
 * (GET /schools/:schoolId/leave): the month on show, and the roster's window
 * around today so requests waiting for later days show too. Each read stays
 * inside the server's 400-day range however far back the month is.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, CalendarPlus } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { Avatar, Flag, InlineAlert, PillSelect, PulseBand, PulseSection, SearchPill, cn } from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'
import { useActiveSchoolId } from '../stores/app.store'
import { rosterLeaveWindow, usePeopleRoster, useSchoolDays, useSchoolLeave } from '../hooks/usePeopleData'
import { useApproveLeave, useCancelLeave, useCreateLeaveRequest, useRejectLeave } from '../hooks/useStaff'
import { parseApiError } from '../services/people.service'
import {
  BOARD_CHIPS,
  buildLeaveBoard,
  calendarKindOf,
  JOB_FAMILIES,
  LEAVE_SERIES,
  isTaken,
  jobKey,
  leaveSeries,
  offeredLeaveTypes,
  leaveTypeKey,
  monthLabel,
  schoolMonthOf,
  shiftMonth,
  type BoardChip,
  type LeaveRow,
  type LeaveSearch,
} from '../lib/people'
import { DayStrip } from '../components/leave/DayStrip'
import { LeaveList } from '../components/leave/LeaveList'
import { LeaveQuickLook } from '../components/leave/LeaveQuickLook'
import { RecordLeave, type RecordLeaveInput } from '../components/leave/RecordLeave'
import { SERIES_FILL } from '../components/people-ui/tones'
import { Pending, SeriesBar, TileButton } from '../components/people-ui/kit'
import { useIsPhone } from '@edforge/ui'
import { PhoneLeave } from './phone/PhoneLeave'
import { PhoneRecordLeave } from './phone/PhoneRecordLeave'

const CHIP = 'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const CHIP_OFF = 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-secondary))] hover:border-[rgb(var(--border-primary)/0.75)]'
const CHIP_ON = 'border-transparent bg-[rgb(var(--area-people-soft))] text-[rgb(var(--area-people-ink))] font-semibold'
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

function DesktopLeave() {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as LeaveSearch
  const schoolId = useActiveSchoolId()
  const isAdmin = useIsTenantAdmin()
  const isLead = useIsSchoolLead(schoolId)
  const archetype = useTenantContext().archetype ?? null
  const { today, calendar, format, formatRange } = useSchoolDate()
  const kind = calendarKindOf(calendar)
  const month = useMemo(() => schoolMonthOf(search.month ?? today, kind), [search.month, today, kind])
  const schoolDays = useSchoolDays(schoolId)
  const roster = usePeopleRoster(schoolId)
  // The month on show, and the window around today (the roster's read, so it is
  // shared) for requests waiting for later days. Two reads, never one range
  // spanning both: an old month would stretch it past the server's 400 days.
  const around = rosterLeaveWindow(today)
  const inWindow = month.from >= around.from && month.to <= around.to
  const monthQuery = useSchoolLeave(schoolId, month.from, month.to, isLead && !inWindow)
  const windowQuery = useSchoolLeave(schoolId, around.from, around.to, isLead)
  const leaveQuery = {
    isSuccess: windowQuery.isSuccess && (inWindow || monthQuery.isSuccess),
    isError: windowQuery.isError || (!inWindow && monthQuery.isError),
    truncated: !!windowQuery.data?.truncated || (!inWindow && !!monthQuery.data?.truncated),
    refetch: () => {
      void windowQuery.refetch()
      if (!inWindow) void monthQuery.refetch()
    },
  }
  const leaves = useMemo(() => {
    const byId = new Map((windowQuery.data?.items ?? []).map((l) => [l.leaveId, l]))
    if (!inWindow) for (const l of monthQuery.data?.items ?? []) byId.set(l.leaveId, l)
    return [...byId.values()]
  }, [windowQuery.data, monthQuery.data, inWindow])
  const chip: BoardChip = (search.f && ([...BOARD_CHIPS, 'back'] as readonly string[]).includes(search.f) ? search.f : 'wait') as BoardChip
  const jobOf = useCallback((staffId: string) => roster.rows.find((r) => r.id === staffId)?.staff.role, [roster.rows])
  const board = useMemo(
    () => buildLeaveBoard({ leaves, month, today, schoolDays, chip, day: search.day, q: search.q, type: search.type, job: search.job, jobOf, sort: search.sort }),
    [leaves, month, today, schoolDays, chip, search.day, search.q, search.type, search.job, jobOf, search.sort],
  )
  const approve = useApproveLeave()
  const reject = useRejectLeave()
  const cancel = useCancelLeave()
  const create = useCreateLeaveRequest()
  const [busyId, setBusyId] = useState<string>()
  const [recordBusy, setRecordBusy] = useState(false)
  const [turnDownId, setTurnDownId] = useState<string>()
  /**
   * The request Record leave created whose approval has not gone through yet,
   * keyed by what was asked for. A retry approves it instead of creating a
   * second request; a different person, dates, type or length start afresh.
   */
  const created = useRef<{ key: string; leaveId: string; staffName: string } | undefined>(undefined)
  useEffect(() => {
    if (!search.rec) created.current = undefined
  }, [search.rec])

  /** Opening or closing Record leave drops the person a profile handed in, unless the patch names one. */
  const set = (patch: Partial<LeaveSearch>) =>
    void navigate({ to: '/leave', search: (prev: Record<string, unknown>) => ({ ...prev, ...('rec' in patch && !('who' in patch) && { who: undefined }), ...patch }), replace: true })
  const selected = search.sel ? board.rows.find((r) => r.leave.leaveId === search.sel) ?? null : null
  const personOf = (staffId: string) => roster.rows.find((r) => r.id === staffId)
  const focusRow = (id: string) => window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus(), 0)
  const weekdayName = (w: number) => t(`leaveBoard.weekday.${WEEKDAYS[w]}`)
  const n = (v: number) => localDigits(v, i18n.language)
  const offDays = [0, 1, 2, 3, 4, 5, 6].filter((w) => !schoolDays.includes(w)).map((w) => weekdayName(w).slice(0, 3))

  const decide = async (row: LeaveRow, run: () => Promise<unknown>, done: string) => {
    setBusyId(row.leave.leaveId)
    try {
      await run()
      toast.success(done)
    } catch (err) {
      toast.error(parseApiError(err).message)
    } finally {
      setBusyId(undefined)
    }
  }
  const onApprove = (row: LeaveRow, note = '') =>
    void decide(row, () => approve.mutateAsync({ staffId: row.leave.staffId, leaveId: row.leave.leaveId, data: note ? { approvalNotes: note } : {} }), t('leaveBoard.done.approved', { name: row.leave.staffName }))
  const onTurnDown = (row: LeaveRow, reason: string) =>
    void decide(row, () => reject.mutateAsync({ staffId: row.leave.staffId, leaveId: row.leave.leaveId, data: { rejectionReason: reason } }), t('leaveBoard.done.turnedDown', { name: row.leave.staffName }))
  const onCancel = (row: LeaveRow, reason: string) =>
    void decide(row, () => cancel.mutateAsync({ staffId: row.leave.staffId, leaveId: row.leave.leaveId, data: { cancellationReason: reason } }), t('leaveBoard.done.cancelled', { name: row.leave.staffName }))

  const record = async (input: RecordLeaveInput) => {
    setRecordBusy(true)
    const key = [input.staffId, input.startDate, input.endDate, input.leaveType, input.half].join('|')
    if (created.current?.key !== key) created.current = undefined
    try {
      if (!created.current) {
        const made = await create.mutateAsync({
          staffId: input.staffId,
          data: { leaveType: input.leaveType, startDate: input.startDate, endDate: input.endDate, durationType: input.half ? 'half_day_pm' : 'full_day', ...(input.reason && { reason: input.reason }) },
        })
        created.current = { key, leaveId: made.leaveId, staffName: made.staffName }
      }
      const made = created.current
      await approve.mutateAsync({ staffId: input.staffId, leaveId: made.leaveId, data: { approvalNotes: t('leaveBoard.record.note') } })
      created.current = undefined
      toast.success(t('leaveBoard.done.recorded', { name: made.staffName }))
      set({ rec: undefined, sel: made.leaveId, f: 'all' })
    } catch (err) {
      toast.error(parseApiError(err).message)
    } finally {
      setRecordBusy(false)
    }
  }

  if (!schoolId) return null
  if (!isLead) {
    return (
      <div className="p-6">
        <h1 className="sr-only">{t('leaveBoard.title')}</h1>
        <InlineAlert variant="info">{t('leaveBoard.leadsOnly')}</InlineAlert>
      </div>
    )
  }

  const othersFor = (row: LeaveRow) => leaves.filter((o) => o.leaveId !== row.leave.leaveId && o.staffId !== row.leave.staffId && isTaken(o.status) && o.startDate <= row.leave.endDate && o.endDate >= row.leave.startDate)
  const searching = !!search.q?.trim()
  const ready = leaveQuery.isSuccess
  const panelOpen = !!selected || !!search.rec

  return (
    <div className="flex flex-col gap-5 p-6">
      <h1 className="sr-only">{t('leaveBoard.title')}</h1>
      {leaveQuery.isError && (
        <InlineAlert variant="danger">
          <span className="flex flex-wrap items-center gap-3">
            {t('leaveBoard.error')}
            <button type="button" className="font-semibold underline" onClick={() => void leaveQuery.refetch()}>{t('staffList.retry')}</button>
          </span>
        </InlineAlert>
      )}
      {leaveQuery.truncated && <InlineAlert variant="warning">{t('leaveBoard.truncated')}</InlineAlert>}

      <PulseBand
        label={t('leaveBoard.band')}
        head={
          <>
            <span className="flex items-center rounded-xl border border-[rgb(var(--border-primary)/0.6)] bg-[rgb(var(--background-secondary))]">
              <button type="button" className="grid h-9 w-9 place-items-center rounded-l-xl hover:bg-[rgb(var(--background-tertiary))]" aria-label={t('leaveBoard.prevMonth')} onClick={() => set({ month: shiftMonth(month, -1), day: undefined, sel: undefined })}>
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <b className="min-w-32 text-center text-base text-[rgb(var(--text-primary))]" aria-live="polite">{monthLabel(month, i18n.language?.startsWith('ne') ? 'ne' : 'en')}</b>
              <button type="button" className="grid h-9 w-9 place-items-center rounded-r-xl hover:bg-[rgb(var(--background-tertiary))]" aria-label={t('leaveBoard.nextMonth')} onClick={() => set({ month: shiftMonth(month, 1), day: undefined, sel: undefined })}>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </span>
            <span className="min-w-0 text-sm text-[rgb(var(--text-secondary))]">
              {t('leaveBoard.showingA')} <b className="font-semibold text-[rgb(var(--text-primary))]">{t('leaveBoard.showingB', { month: monthLabel(month, i18n.language?.startsWith('ne') ? 'ne' : 'en').split(' ')[0] })}</b>
              {kind === 'bs' && <> · {formatRange(month.from, month.to, 'monthDay', { calendar: 'gregorian' })}</>}
            </span>
            {search.month && (
              <button type="button" className="text-sm font-semibold text-[rgb(var(--text-primary))] hover:underline" onClick={() => set({ month: undefined, day: undefined })}>{t('leaveBoard.thisMonth')}</button>
            )}
            {isAdmin && (
              <span className="ml-auto">
                <TileButton icon={<CalendarPlus />} onClick={() => set({ rec: true, sel: undefined })}>{t('leaveBoard.record.open')}</TileButton>
              </span>
            )}
          </>
        }
        lead={
          <DayStrip
            days={board.strip}
            selected={search.day}
            onPick={(day) => set({ day, sel: undefined, f: day ? 'all' : undefined })}
            weekdayName={weekdayName}
            total={<><b className="text-lg font-bold tabular-nums text-[rgb(var(--text-primary))]">{ready ? n(board.monthDays) : '—'}</b><span className="text-xs text-[rgb(var(--text-secondary))]">{t('leaveBoard.daysOff')}</span></>}
            legend={
              <span className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-xs text-[rgb(var(--text-secondary))]" aria-hidden="true">
                {LEAVE_SERIES.map((k) => (
                  <span key={k} className="inline-flex items-center gap-1.5"><i className={cn('block h-2 w-2 rounded-full', SERIES_FILL[k])} />{t(`leaveBoard.key.${k}`)}</span>
                ))}
                <span>{t('leaveBoard.key.hatched')}</span>
                {offDays.length > 0 && <span>{t('leaveBoard.dayOffKey', { days: offDays.join(', ') })}</span>}
              </span>
            }
          />
        }
      >
        <PulseSection tone="blue" label={t('leaveBoard.awayToday')} value={ready ? n(board.awayToday) : '—'} unit={t('leaveBoard.awayUnit', { count: board.awayToday, date: format(today, 'weekday').split(' · ')[0] })}>
          <span className="flex flex-wrap items-center gap-3">
            {board.awayIds.length > 0 && (
              <span className="flex -space-x-1">
                {board.awayIds.slice(0, 6).map((id) => {
                  const p = personOf(id)
                  return <Avatar key={id} name={p?.name ?? '?'} src={avatarUrl('staff', id)} size="sm" className="ring-2 ring-[rgb(var(--background-primary))]" />
                })}
              </span>
            )}
            {board.awayIds.some((id) => (personOf(id)?.teaching.classrooms.length ?? 0) > 0) && (
              <span className="inline-flex items-center gap-1.5 text-xs text-[rgb(var(--text-secondary))]">{t('leaveBoard.cover')} <Pending>{t('staffLook.needsBackend')}</Pending></span>
            )}
          </span>
        </PulseSection>
        <PulseSection
          tone="orange"
          label={t('leaveBoard.thisMonthDays')}
          value={ready ? n(board.monthDays) : '—'}
          unit={t('leaveBoard.monthUnit', { count: board.monthPeople, n: n(board.monthPeople) })}
          caption={board.mostly ? t('leaveBoard.mostly', { name: board.mostly.name, type: t(leaveTypeKey(board.mostly.type, archetype)).toLowerCase() }) : undefined}
        >
          <SeriesBar
            label={board.monthByType.map((x) => `${t(leaveTypeKey(x.type, archetype))} ${x.days}`).join(', ')}
            parts={board.monthByType.map((x) => ({ value: x.days, fill: SERIES_FILL[leaveSeries(x.type)] }))}
          />
        </PulseSection>
        <PulseSection tone="orange" label={t('leaveBoard.toAnswerT')} value={leaveQuery.isError ? '—' : undefined} caption={leaveQuery.isError ? t('staffList.leaveUnknown') : board.waiting || board.backSoon ? t('leaveBoard.pickOne') : t('leaveBoard.allAnswered')}>
          {!leaveQuery.isError && <span className="flex flex-wrap gap-2" role="group" aria-label={t('leaveBoard.toAnswerT')}>
            {(board.waiting > 0 || chip === 'wait') && <Flag tone="orange" count={n(board.waiting)} label={t('leaveBoard.flag.wait')} pressed={!searching && chip === 'wait'} onClick={() => set({ f: undefined, q: undefined, sel: undefined, day: undefined })} />}
            {(board.backSoon > 0 || chip === 'back') && <Flag tone="teal" count={n(board.backSoon)} label={t('leaveBoard.flag.back')} pressed={!searching && chip === 'back'} onClick={() => set({ f: chip === 'back' ? undefined : 'back', q: undefined, sel: undefined, day: undefined })} />}
          </span>}
        </PulseSection>
      </PulseBand>

      <div className="flex flex-wrap items-center gap-2">
        <SearchPill className="w-72 max-w-full" value={search.q ?? ''} onChange={(q) => set({ q: q || undefined, sel: undefined })} placeholder={t('leaveBoard.search2')} />
        <PillSelect
          label={t('leaveBoard.type')}
          value={search.type ?? ''}
          active={!!search.type}
          options={[{ value: '', label: t('leaveBoard.anyType') }, ...offeredLeaveTypes(archetype).map((k) => ({ value: k, label: t(leaveTypeKey(k, archetype)) }))]}
          onChange={(v) => set({ type: v || undefined, sel: undefined })}
        />
        <PillSelect
          label={t('leaveBoard.role')}
          value={search.job ?? ''}
          active={!!search.job}
          options={[{ value: '', label: t('leaveBoard.anyRole') }, ...JOB_FAMILIES.flatMap((f) => f.jobs).map((j) => ({ value: j, label: t(jobKey(j)) }))]}
          onChange={(v) => set({ job: v || undefined, sel: undefined })}
        />
        {search.day && (
          <button type="button" className={cn(CHIP, CHIP_ON)} onClick={() => set({ day: undefined })} aria-label={t('leaveBoard.clearDay')}>
            {format(search.day, 'monthDay')} ×
          </button>
        )}
        <span className="ml-auto">
          <PillSelect
            label={t('leaveBoard.sort')}
            value={search.sort ?? ''}
            options={[{ value: '', label: t('leaveBoard.sortSoon') }, { value: 'asked', label: t('leaveBoard.sortAsked') }, { value: 'name', label: t('leaveBoard.sortName') }]}
            onChange={(v) => set({ sort: (v || undefined) as LeaveSearch['sort'] })}
          />
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label={t('chips.label')} className="flex flex-wrap gap-2">
          {BOARD_CHIPS.map((c) => {
            const on = !searching && chip === c
            return (
              <button key={c} type="button" aria-pressed={on} className={cn(CHIP, on ? CHIP_ON : CHIP_OFF)} onClick={() => set({ f: c === 'wait' ? undefined : c, q: undefined, sel: undefined })}>
                {t(`leaveBoard.chips.${c}`)} <b className="font-semibold tabular-nums opacity-80">{ready ? board.chips[c] : '—'}</b>
              </button>
            )
          })}
        </div>
        <span className="text-xs text-[rgb(var(--text-tertiary))]" aria-live="polite">
          {searching ? t('leaveBoard.showingWhat.match') : search.day ? t('leaveBoard.showingWhat.day', { date: format(search.day, 'monthDay') }) : t(`leaveBoard.showingWhat.${chip}`)}
          {kind === 'bs' && <> · {t('leaveBoard.datesNote')}</>}
        </span>
      </div>

      {!ready && !leaveQuery.isError ? (
        <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">{t('leaveBoard.loading')}</p>
      ) : (
        <div className={cn(panelOpen && 'grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]')}>
          <LeaveList
            rows={board.rows}
            selectedId={selected?.leave.leaveId}
            canDecide={isAdmin}
            busyId={busyId}
            onOpen={(r) => set({ sel: r.leave.leaveId, rec: undefined })}
            onApprove={(r) => onApprove(r)}
            onReview={(r) => set({ sel: r.leave.leaveId, rec: undefined })}
            onTurnDown={(r) => {
              setTurnDownId(r.leave.leaveId)
              set({ sel: r.leave.leaveId, rec: undefined })
            }}
            classesOf={(id) => {
              const p = personOf(id)
              return !p || p.readiness.classrooms === null ? null : p.teaching.classrooms.length
            }}
            today={today}
            footer={t('leaveBoard.table.footer', { shown: n(board.rows.length), total: n(board.total), month: monthLabel(month, i18n.language?.startsWith('ne') ? 'ne' : 'en').split(' ')[0] })}
            emptyText={leaveQuery.isError ? t('staffList.leaveUnknown') : chip === 'wait' && !searching && !search.day ? t('leaveBoard.empty.wait') : t('leaveBoard.empty.filtered')}
            onClear={!leaveQuery.isError && (searching || search.day || chip !== 'wait') ? () => set({ q: undefined, day: undefined, f: undefined }) : undefined}
          />
          {search.rec && isAdmin && (
            <div className="xl:sticky xl:top-4">
              <RecordLeave key={search.who ?? ''} people={roster.rows} busy={recordBusy} defaultDay={search.day} defaultStaffId={search.who} onClose={() => set({ rec: undefined })} onSave={(input) => void record(input)} />
            </div>
          )}
          {selected && !search.rec && (
            <div className="xl:sticky xl:top-4">
              <LeaveQuickLook
                key={`${selected.leave.leaveId}-${turnDownId === selected.leave.leaveId}`}
                startTurningDown={turnDownId === selected.leave.leaveId}
                row={selected}
                person={personOf(selected.leave.staffId)}
                today={today}
                schoolDays={schoolDays}
                yearStart={roster.yearStart}
                others={othersFor(selected)}
                canDecide={isAdmin}
                busy={busyId === selected.leave.leaveId}
                onClose={() => set({ sel: undefined })}
                returnFocus={() => focusRow(selected.leave.leaveId)}
                onApprove={(note) => onApprove(selected, note)}
                onTurnDown={(reason) => onTurnDown(selected, reason)}
                onCancel={(reason) => onCancel(selected, reason)}
                onOpenPerson={() => void navigate({ to: '/staff/$staffId', params: { staffId: selected.leave.staffId }, search: { tab: 'leave' } })}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function LeavePage() {
  const isPhone = useIsPhone()
  const rec = (useSearch({ strict: false }) as LeaveSearch).rec
  if (!isPhone) return <DesktopLeave />
  return rec ? <PhoneRecordLeave /> : <PhoneLeave />
}
