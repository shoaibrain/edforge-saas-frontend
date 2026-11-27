/**
 * People › Leave (/people/leave?f&day&month&sel&rec&q).
 *
 * A band led by the month as a strip of days (who is away each day, coloured
 * by type; waiting requests hatched), then Away today, This month and
 * Waiting. Search, the month, and Record leave; chips Waiting · Away now ·
 * Approved · Turned down · All; a row per request with inline Approve (or
 * Review when someone is already away then) and Turn down; the request or the
 * Record leave form in the quick-look slot. One call reads the school's leave
 * for the month (GET /schools/:schoolId/leave).
 */
import { useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, CalendarPlus } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { InlineAlert, PulseBand, PulseSection, SearchPill, buttonVariants, cn } from '@edforge/ui'
import { useActiveSchoolId } from '../stores/app.store'
import { usePeopleRoster, useSchoolDays, useSchoolLeave } from '../hooks/usePeopleData'
import { useApproveLeave, useCancelLeave, useCreateLeaveRequest, useRejectLeave } from '../hooks/useStaff'
import { parseApiError } from '../services/people.service'
import {
  BOARD_CHIPS,
  addDays,
  buildLeaveBoard,
  calendarKindOf,
  isTaken,
  leaveHue,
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
import { FILL } from '../components/people-ui/tones'

const CHIP = 'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const CHIP_OFF = 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-secondary))] hover:border-[rgb(var(--border-primary)/0.75)]'
const CHIP_ON = 'border-transparent bg-[rgb(var(--area-people-soft))] text-[rgb(var(--area-people-ink))] font-semibold'
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

export default function LeavePage() {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as LeaveSearch
  const schoolId = useActiveSchoolId()
  const isAdmin = useIsTenantAdmin()
  const isLead = useIsSchoolLead(schoolId)
  const archetype = useTenantContext().archetype ?? null
  const { today, calendar, format } = useSchoolDate()
  const kind = calendarKindOf(calendar)
  const month = useMemo(() => schoolMonthOf(search.month ?? today, kind), [search.month, today, kind])
  const schoolDays = useSchoolDays(schoolId)
  const roster = usePeopleRoster(schoolId)
  // The month, plus two months ahead so requests waiting for later days show too.
  const later = addDays(today, 62)
  const earlier = addDays(today, -31)
  const leaveQuery = useSchoolLeave(schoolId, month.from < earlier ? month.from : earlier, month.to > later ? month.to : later, isLead)
  const leaves = useMemo(() => leaveQuery.data?.items ?? [], [leaveQuery.data])
  const chip: BoardChip = (search.f && (BOARD_CHIPS as readonly string[]).includes(search.f) ? search.f : 'wait') as BoardChip
  const board = useMemo(
    () => buildLeaveBoard({ leaves, month, today, schoolDays, chip, day: search.day, q: search.q }),
    [leaves, month, today, schoolDays, chip, search.day, search.q],
  )
  const approve = useApproveLeave()
  const reject = useRejectLeave()
  const cancel = useCancelLeave()
  const create = useCreateLeaveRequest()
  const [busyId, setBusyId] = useState<string>()
  const [recordBusy, setRecordBusy] = useState(false)
  const [turnDownId, setTurnDownId] = useState<string>()

  const set = (patch: Partial<LeaveSearch>) => void navigate({ to: '/leave', search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }), replace: true })
  const selected = search.sel ? board.rows.find((r) => r.leave.leaveId === search.sel) ?? null : null
  const personOf = (staffId: string) => roster.rows.find((r) => r.id === staffId)
  const focusRow = (id: string) => window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus(), 0)
  const weekdayName = (w: number) => t(`leaveBoard.weekday.${WEEKDAYS[w]}`)
  const n = (v: number) => localDigits(v, i18n.language)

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
    try {
      const made = await create.mutateAsync({
        staffId: input.staffId,
        data: { leaveType: input.leaveType, startDate: input.startDate, endDate: input.endDate, durationType: input.half ? 'half_day_pm' : 'full_day', ...(input.reason && { reason: input.reason }) },
      })
      await approve.mutateAsync({ staffId: input.staffId, leaveId: made.leaveId, data: { approvalNotes: t('leaveBoard.record.note') } })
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
      {leaveQuery.data?.truncated && <InlineAlert variant="warning">{t('leaveBoard.truncated')}</InlineAlert>}

      <PulseBand
        label={t('leaveBoard.band')}
        head={
          <>
            <span className="flex items-center gap-1">
              <button type="button" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[rgb(var(--background-tertiary))]" aria-label={t('leaveBoard.prevMonth')} onClick={() => set({ month: shiftMonth(month, -1), day: undefined, sel: undefined })}>
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <b className="min-w-36 text-center text-base text-[rgb(var(--text-primary))]" aria-live="polite">{monthLabel(month, i18n.language?.startsWith('ne') ? 'ne' : 'en')}</b>
              <button type="button" className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[rgb(var(--background-tertiary))]" aria-label={t('leaveBoard.nextMonth')} onClick={() => set({ month: shiftMonth(month, 1), day: undefined, sel: undefined })}>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
              {search.month && (
                <button type="button" className="ml-1 text-sm font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline" onClick={() => set({ month: undefined, day: undefined })}>{t('leaveBoard.thisMonth')}</button>
              )}
            </span>
            <span className="ml-auto flex flex-wrap items-center gap-3 text-xs text-[rgb(var(--text-tertiary))]" aria-hidden="true">
              {(['orange', 'blue', 'gold', 'violet', 'teal'] as const).map((h) => (
                <span key={h} className="inline-flex items-center gap-1"><i className={cn('block h-2.5 w-2.5 rounded-sm', FILL[h])} />{t(`leaveBoard.key.${h}`)}</span>
              ))}
              <span>{t('leaveBoard.key.hatched')}</span>
            </span>
          </>
        }
        lead={<DayStrip days={board.strip} selected={search.day} onPick={(day) => set({ day, sel: undefined, f: day ? 'all' : undefined })} weekdayName={weekdayName} />}
      >
        <PulseSection tone="blue" label={t('leaveBoard.awayToday')} value={ready ? n(board.awayToday) : '—'} unit={t('leaveBoard.ofStaff', { n: n(roster.counts.onStaff) })} />
        <PulseSection tone="orange" label={t('leaveBoard.thisMonthDays')} value={ready ? n(board.monthDays) : '—'} unit={t('leaveBoard.workingDays')}>
          <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[rgb(var(--text-secondary))]">
            {board.monthByType.map((x) => (
              <span key={x.type} className="inline-flex items-center gap-1"><i className={cn('block h-2 w-2 rounded-full', FILL[leaveHue(x.type)])} aria-hidden="true" />{t(leaveTypeKey(x.type, archetype))} {n(x.days)}</span>
            ))}
          </span>
        </PulseSection>
        <PulseSection
          tone="gold"
          label={t('leaveBoard.waiting')}
          value={ready ? n(board.waiting) : '—'}
          unit={t('leaveBoard.toAnswer')}
          action={
            isAdmin ? (
              <button type="button" className={buttonVariants({ size: 'sm' })} onClick={() => set({ rec: true, sel: undefined })}>
                <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                {t('leaveBoard.record.open')}
              </button>
            ) : undefined
          }
        />
      </PulseBand>

      <div className="flex flex-wrap items-center gap-2">
        <SearchPill className="w-72 max-w-full" value={search.q ?? ''} onChange={(q) => set({ q: q || undefined, sel: undefined })} placeholder={t('leaveBoard.search')} />
        {search.day && (
          <button type="button" className={cn(CHIP, CHIP_ON)} onClick={() => set({ day: undefined })} aria-label={t('leaveBoard.clearDay')}>
            {format(search.day, 'monthDay')} ×
          </button>
        )}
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
            emptyText={chip === 'wait' && !searching && !search.day ? t('leaveBoard.empty.wait') : t('leaveBoard.empty.filtered')}
            onClear={searching || search.day || chip !== 'wait' ? () => set({ q: undefined, day: undefined, f: undefined }) : undefined}
          />
          {search.rec && isAdmin && (
            <div className="xl:sticky xl:top-4">
              <RecordLeave people={roster.rows} busy={recordBusy} defaultDay={search.day} onClose={() => set({ rec: undefined })} onSave={(input) => void record(input)} />
            </div>
          )}
          {selected && !search.rec && (
            <div className="xl:sticky xl:top-4">
              <LeaveQuickLook
                key={`${selected.leave.leaveId}-${turnDownId === selected.leave.leaveId}`}
                startTurningDown={turnDownId === selected.leave.leaveId}
                row={selected}
                person={personOf(selected.leave.staffId)}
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
