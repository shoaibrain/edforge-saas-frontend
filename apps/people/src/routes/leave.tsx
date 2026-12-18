/**
 * People › Leave (/people/leave), the approved Leave board (P6): one page at
 * every width. Whose leave waits on me, and who is away this month.
 *
 * - iPad and desktop open on the Month view (`LeaveMonth`): waiting requests,
 *   away today, and the month as a calendar of first names with closed days.
 *   List (`view=list`) is the shared DataTable with the sheet for whoever is
 *   looking (`leaveSheet`). A phone gets the list only, grouped by when.
 * - Whoever decides leave (manage:staff, useStaffRights) gets Waiting on you,
 *   bulk Approve for requests that don't overlap, and the Decide panel's
 *   answers; a vice principal reads the same requests and decides nothing.
 *   Anyone who is not one of the school's leaders gets No access (D-19).
 * - A row, a name on the calendar or a waiting request opens the one Decide
 *   panel (`?sel=`, a sheet on phone); there is no inline answer, so who else
 *   is away is seen first.
 * - The school's leave is read twice (GET /schools/:schoolId/leave): the
 *   window around today and the month on show (useBoardLeave).
 */
import { useCallback, useEffect, useMemo } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { CalendarPlus, Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { useIsSchoolLead } from '@edforge/abac'
import {
  Button,
  DataTable,
  ErrorState,
  FilterPill,
  InlineAlert,
  LoadingState,
  MobilePageFrame,
  NoAccess,
  PageHero,
  listQueryKey,
  useIsPhone,
  useIsPhonePortrait,
  useListSelection,
  usePageActions,
  useTableUrlState,
  type ListSearch,
  type ListStateKind,
} from '@edforge/ui'
import { useActiveSchoolId } from '../stores/app.store'
import { useMonthClosures, usePeopleRoster, useSchoolDays } from '../hooks/usePeopleData'
import { useBoardLeave } from '../hooks/useBoardLeave'
import { useLeaveDecisions, useRecordLeave } from '../hooks/useLeaveDecisions'
import { useStaffRights } from '../hooks/useStaffRights'
import {
  calendarKindOf,
  departmentsOf,
  inDepartment,
  inLeavePreset,
  jobKey,
  leaveGroupStarts,
  leavePresetCounts,
  leaveRows,
  leaveSummary,
  leaveTypeKey,
  monthLabel,
  monthWeeks,
  offeredLeaveTypes,
  orderLeaveRows,
  presetsFor,
  schoolMonthOf,
  shiftMonth,
  type LeaveGroup,
  type LeavePreset,
  type LeaveRow,
  type LeaveSearch,
} from '../lib/people'
import { leaveSheet } from '../components/leave/leave-sheet'
import { LeaveMonth } from '../components/leave/LeaveMonth'
import { DecidePanel } from '../components/leave/DecidePanel'
import { RecordLeave, type RecordLeaveInput } from '../components/leave/RecordLeave'
import { Segmented } from '../components/people-ui/choices'
import { TileButton } from '../components/people-ui/kit'
import { OfflineFresh } from '../components/people-ui/OfflineFresh'
import { PhoneRecordLeave } from './phone/PhoneRecordLeave'
import { usePush } from './phone/push'

/** The Month view lists this many waiting requests, the oldest asks; List shows them all. */
const WAITING_SHOWN = 3

function LeaveBoard() {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const push = usePush()
  const phone = useIsPhone()
  const portrait = useIsPhonePortrait()
  const raw = useSearch({ strict: false }) as LeaveSearch
  const schoolId = useActiveSchoolId()
  const isLead = useIsSchoolLead(schoolId)
  const { canDecideLeave: decides } = useStaffRights(schoolId)
  const archetype = useTenantContext().archetype ?? null
  const { today, calendar } = useSchoolDate()
  const kind = calendarKindOf(calendar)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const n = (v: number) => localDigits(v, i18n.language)
  const month = useMemo(() => schoolMonthOf(raw.month ?? today, kind), [raw.month, today, kind])
  const current = useMemo(() => schoolMonthOf(today, kind), [today, kind])
  const view = phone ? 'list' : raw.view === 'cards' ? 'list' : (raw.view ?? 'month')
  const schoolDays = useSchoolDays(schoolId)
  const roster = usePeopleRoster(schoolId, { leave: true, classrooms: true })
  const leaveQuery = useBoardLeave(schoolId, month, today, isLead)
  const closures = useMonthClosures(schoolId, month.from, month.to, isLead && view === 'month')
  const decisions = useLeaveDecisions()
  const recorder = useRecordLeave()
  const { forget } = recorder
  useEffect(() => {
    if (!raw.rec) forget()
  }, [raw.rec, forget])

  const all = useMemo(() => leaveRows({ leaves: leaveQuery.leaves, month, today, schoolDays }), [leaveQuery.leaves, month, today, schoolDays])
  const people = useMemo(() => new Map(roster.rows.map((r) => [r.id, r])), [roster.rows])
  const personOf = useCallback((id: string) => people.get(id), [people])
  const jobOf = useCallback(
    (id: string) => {
      const p = people.get(id)
      return p ? [t(jobKey(p.staff.role), { defaultValue: p.staff.role }), p.staff.title].filter(Boolean).join(' · ') : ''
    },
    [people, t],
  )
  const departments = useMemo(() => departmentsOf(roster.rows.filter((r) => r.onStaff)), [roster.rows])
  const types = useMemo(() => {
    const offered = offeredLeaveTypes(archetype) as string[]
    return [...new Set([...offered, ...all.map((r) => r.leave.leaveType as string)])].map((k) => ({ value: k, label: t(leaveTypeKey(k, archetype)) }))
  }, [archetype, all, t])
  const months = useMemo(() => {
    const out: Array<{ value: string; label: string }> = []
    let m = current
    for (let i = 0; i < 6; i++) {
      m = schoolMonthOf(shiftMonth(m, -1), kind)
      out.unshift({ value: m.from, label: monthLabel(m, lang) })
    }
    m = current
    for (let i = 0; i < 2; i++) {
      m = schoolMonthOf(shiftMonth(m, 1), kind)
      out.push({ value: m.from, label: monthLabel(m, lang) })
    }
    if (month.from !== current.from && !out.some((o) => o.value === month.from)) out.push({ value: month.from, label: monthLabel(month, lang) })
    return out
  }, [current, month, kind, lang])

  const sheet = useMemo(
    () =>
      leaveSheet({
        t,
        decides,
        today,
        personOf,
        jobOf,
        types,
        departments,
        months,
        monthAll: monthLabel(current, lang),
        onApprove: (rows) => void decisions.approveAll(rows).then(() => bulk.clear()),
      }),
    // bulk is read when the action runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, decides, today, personOf, jobOf, types, departments, months, current, lang],
  )
  const go = useCallback(
    (next: ListSearch | Partial<LeaveSearch>) => void navigate({ to: '/leave', search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true }),
    [navigate],
  )
  const url = useTableUrlState(raw as Record<string, unknown>, go, sheet)
  const presets = presetsFor(decides)
  const preset = presets.includes(url.preset as LeavePreset) ? (url.preset as LeavePreset) : undefined
  const type = url.filter('type')
  const dept = decides ? url.filter('dept') : undefined
  const q = url.query.q?.trim().toLowerCase()
  const searched = useMemo(
    () =>
      all.filter((r) => {
        if (q && !`${r.leave.staffName} ${r.leave.reason ?? ''}`.toLowerCase().includes(q)) return false
        if (type && r.leave.leaveType !== type) return false
        const p = people.get(r.leave.staffId)
        return !dept || (!!p && inDepartment(p, dept))
      }),
    [all, q, type, dept, people],
  )
  const counts = useMemo(() => leavePresetCounts(searched, today, decides), [searched, today, decides])
  const rows = useMemo(() => orderLeaveRows(preset ? searched.filter((r) => inLeavePreset(r, preset, today, decides)) : searched, today), [searched, preset, today, decides])
  const groupLabel = (g: LeaveGroup) => (g === 'wait' ? (decides ? t('leaveBoard.board.waitingYou') : t('leaveBoard.board.waitingPrincipal')) : t(`leaveBoard.group.${g}`))
  const groups = url.query.sort ? undefined : leaveGroupStarts(rows, today).map(({ at, group }) => ({ at, label: groupLabel(group) }))
  const bulk = useListSelection({ pageIds: rows.map((r) => r.leave.leaveId), allIds: rows.map((r) => r.leave.leaveId), enabled: decides, resetKey: JSON.stringify(listQueryKey(url.query)) })
  const waiting = useMemo(() => orderLeaveRows(searched.filter((r) => r.state === 'wait'), today), [searched, today])
  const weeks = useMemo(() => monthWeeks(month, schoolDays, today, closures), [month, schoolDays, today, closures])
  const summary = leaveSummary(all, month)
  const open = raw.sel ? all.find((r) => r.leave.leaveId === raw.sel) : undefined
  const principal = roster.rows.find((r) => r.onStaff && r.staff.role === 'principal')?.name

  const openRow = (r: LeaveRow) => go({ sel: r.leave.leaveId, rec: undefined })
  const closeOpen = () => {
    const id = raw.sel
    go({ sel: undefined })
    if (id) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus())
  }
  const decided = (ok: boolean) => {
    if (ok) go({ sel: undefined })
    return ok
  }
  const setMonth = (delta: -1 | 1 | 0) => {
    const next = delta === 0 ? current : schoolMonthOf(shiftMonth(month, delta), kind)
    go({ month: next.from === current.from ? undefined : next.from, sel: undefined })
  }
  const record = async (input: RecordLeaveInput) => {
    const made = await recorder.submit({ staffId: input.staffId, leaveType: input.leaveType, startDate: input.startDate, endDate: input.endDate, durationType: input.durationType, reason: input.reason }, true)
    if (made) go({ rec: undefined, who: undefined, sel: made.leaveId })
  }
  const openRecord = () => go({ rec: true, sel: undefined })

  usePageActions(!phone && isLead && decides ? [{ label: t('leaveBoard.record.open'), short: t('leaveBoard.record.short'), kind: 'filled', icon: CalendarPlus, onPress: openRecord }] : null)

  if (!schoolId) return null
  if (!isLead) return <NoAccess page={t('leaveBoard.title')} title={t('leaveBoard.noAccess')} who={t('leaveBoard.leadsOnly')} />

  const ready = leaveQuery.isSuccess
  const sub = ready ? t('leaveBoard.board.sub', { waiting: n(summary.waiting), away: n(summary.awayToday), month: n(summary.month) }) : undefined
  const emptyLine = decides ? t('leaveBoard.board.emptyYou', { month: monthLabel(month, lang) }) : t('leaveBoard.board.emptyViewer', { month: monthLabel(month, lang) })
  const state: ListStateKind | null = leaveQuery.isError ? 'error' : !ready ? 'loading' : all.length === 0 ? 'empty' : rows.length === 0 ? 'filtered' : null
  const viewSwitch = !phone && (
    <Segmented
      label={t('leaveBoard.board.view')}
      value={view}
      options={[{ value: 'month', label: t('leaveBoard.board.month') }, { value: 'list', label: t('leaveBoard.board.list') }]}
      onChange={(v) => go({ view: v === 'month' ? undefined : 'list', sel: undefined })}
    />
  )
  const deptFilter = sheet.filters?.find((f) => f.key === 'dept')
  const panel = open && (
    <DecidePanel
      key={open.leave.leaveId}
      row={open}
      person={personOf(open.leave.staffId)}
      canDecide={decides}
      principal={principal}
      busy={decisions.busy === open.leave.leaveId}
      today={today}
      schoolDays={schoolDays}
      schoolId={schoolId}
      yearStart={roster.yearStart}
      personOf={personOf}
      onClose={closeOpen}
      onApprove={async () => decided(await decisions.approve(open))}
      onTurnDown={async (reason) => decided(await decisions.turnDown(open, reason))}
      onCancel={async (reason) => decided(await decisions.cancel(open, reason))}
    />
  )
  const table = (
    <DataTable
      sheet={sheet}
      rows={rows}
      url={url}
      counts={counts}
      total={all.length}
      selection={decides ? bulk : undefined}
      openId={open?.leave.leaveId}
      onOpen={(r) => (r ? (open?.leave.leaveId === r.leave.leaveId ? closeOpen() : openRow(r)) : closeOpen())}
      groups={groups}
      view={raw.view === 'cards' ? 'cards' : 'list'}
      onView={(v) => go({ view: v === 'cards' ? 'cards' : 'list' })}
      state={state === 'error' ? 'error' : state}
      onRetry={leaveQuery.refetch}
      stateView={state === 'empty' ? <p role="status" className="m-0 px-1 py-4 text-base text-[rgb(var(--text-secondary))]">{emptyLine}</p> : undefined}
    />
  )
  const top = (
    <>
      <OfflineFresh asOf={leaveQuery.asOf} className={phone ? 'm-0' : undefined} />
      {leaveQuery.truncated && <InlineAlert variant="warning">{t('leaveBoard.truncated')}</InlineAlert>}
    </>
  )

  if (phone) {
    return (
      <MobilePageFrame
        title={t('leaveBoard.title')}
        chrome={portrait ? 'root' : 'pushed'}
        subtitle={portrait ? undefined : sub}
        back={{ label: t('peopleOverview.title'), ...push({ to: '/', search: {} }) }}
        barActions={decides ? [{ label: t('leaveBoard.record.open'), short: t('leaveBoard.record.short'), kind: 'filled', icon: CalendarPlus, onPress: openRecord }] : undefined}
        trailing={
          decides ? (
            <Button variant="ghost" size="icon" aria-label={t('leaveBoard.record.open')} onClick={openRecord}>
              <Plus className="h-5 w-5" aria-hidden="true" />
            </Button>
          ) : undefined
        }
      >
        {portrait && sub && <p className="m-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{sub}</p>}
        {top}
        {table}
        {panel}
      </MobilePageFrame>
    )
  }

  const body =
    view === 'list' ? (
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex justify-end">{viewSwitch}</div>
        {table}
      </div>
    ) : leaveQuery.isError ? (
      <ErrorState size="page" title={t('leaveBoard.error')} onRetry={leaveQuery.refetch} />
    ) : !ready ? (
      <LoadingState label={t('leaveBoard.loading')} size="page" />
    ) : (
      <div className="flex min-w-0 flex-col gap-4">
        {all.length === 0 && <p className="m-0 text-base text-[rgb(var(--text-secondary))]">{emptyLine}</p>}
        {waiting.length > WAITING_SHOWN && (
          <p className="m-0 text-base text-[rgb(var(--text-secondary))]">
            {t('leaveBoard.board.big', { waiting: n(waiting.length), away: n(summary.awayToday), shown: n(WAITING_SHOWN) })}{' '}
            <button type="button" className="font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={() => go({ view: 'list', show: decides ? 'wait' : undefined })}>
              {t('leaveBoard.board.seeAll')}
            </button>
          </p>
        )}
        <LeaveMonth
          rows={searched}
          weeks={weeks}
          today={today}
          decides={decides}
          waiting={waiting.slice(0, WAITING_SHOWN)}
          waitingTotal={waiting.length}
          label={monthLabel(month, lang)}
          bs={kind === 'bs'}
          thisMonth={month.from === current.from}
          selectedId={open?.leave.leaveId}
          personOf={personOf}
          onOpen={openRow}
          onMonth={setMonth}
          onToday={() => setMonth(0)}
          tools={
            <>
              {deptFilter && <FilterPill filter={deptFilter} value={dept} onChange={(v) => url.setFilter('dept', v)} />}
              {viewSwitch}
            </>
          }
        />
      </div>
    )

  return (
    <div className="flex flex-col gap-5 p-6 pb-24">
      <PageHero
        variant="page"
        title={t('leaveBoard.title')}
        description={sub}
        menu={decides && <TileButton solid icon={<CalendarPlus />} onClick={openRecord}>{t('leaveBoard.record.open')}</TileButton>}
      />
      {top}
      {raw.rec && decides ? (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_384px]">
          {body}
          <div className="xl:sticky xl:top-4">
            <RecordLeave key={raw.who ?? ''} people={roster.rows} busy={recorder.busy} defaultDay={raw.day} defaultStaffId={raw.who} onClose={() => go({ rec: undefined, who: undefined })} onSave={(input) => void record(input)} />
          </div>
        </div>
      ) : (
        body
      )}
      {panel}
    </div>
  )
}

export default function LeavePage() {
  const phone = useIsPhone()
  const rec = (useSearch({ strict: false }) as LeaveSearch).rec
  return phone && rec ? <PhoneRecordLeave /> : <LeaveBoard />
}
