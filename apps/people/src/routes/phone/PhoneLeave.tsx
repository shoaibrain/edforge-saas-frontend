/**
 * P5 Leave on a phone (/people/leave, #717 plan §4 B1): the BS month, a row per
 * request (waiting ones first, each with its state), and the decision sheet on
 * tap. No day strip, no all-caps weekdays, BS dates only (PE-06). The same
 * leave reads as the desktop board, so the counts agree.
 *
 * It is the one data view (#756 §6.5): a root page upright that keeps the dock,
 * the toolbar, When (Away today, Coming up) and Type in the sheet over the
 * month's loaded requests, so the count is the rows it then shows; chips; the
 * honest filtered-empty state. Waiting / Away now / All gave way to it. Role
 * (Teachers, Office) carries an older `job=` link's narrowing as a chip: it is
 * offered for the families on staff, so the chip shows even in a month where
 * that family asked for no leave (`leaveGroups`).
 */
import { useCallback, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronDown, Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import {
  Button,
  EmptyState,
  FilterSheet,
  GroupedList,
  ListFilterEmpty,
  ListToolbar,
  MobileCardList,
  MobileCardRow,
  MobilePageFrame,
  PickerSheet,
  RowInitials,
  StatusBadge,
  decodeFilters,
  encodeFilters,
  useIsPhonePortrait,
  useListFilters,
} from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { rosterLeaveWindow, usePeopleRoster, useSchoolDays, useSchoolLeave } from '../../hooks/usePeopleData'
import { buildLeaveBoard, calendarKindOf, leaveTypeKey, monthLabel, schoolMonthOf, shiftMonth, type LeaveSearch, type LeaveState } from '../../lib/people'
import { LEAVE_LEGACY_CLEARED, leaveFilters, leaveGroups } from '../../lib/people/list-filters'
import { LeaveDecisionSheet } from './LeaveDecisionSheet'
import { useLeaveDecisions } from './decisions'
import { usePush } from './push'

const STATE_TONE: Record<LeaveState, 'warning' | 'success' | 'neutral'> = { wait: 'warning', ok: 'success', away: 'neutral', taken: 'neutral', no: 'neutral', cancelled: 'neutral' }

export function PhoneLeave() {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const push = usePush()
  const search = useSearch({ strict: false }) as LeaveSearch
  const schoolId = useActiveSchoolId()
  const isAdmin = useIsTenantAdmin()
  const isLead = useIsSchoolLead(schoolId)
  const portrait = useIsPhonePortrait()
  const archetype = useTenantContext().archetype ?? null
  const { today, calendar, format, formatRange } = useSchoolDate()
  const kind = calendarKindOf(calendar)
  const ne = i18n.language?.startsWith('ne')
  const month = useMemo(() => schoolMonthOf(search.month ?? today, kind), [search.month, today, kind])
  const schoolDays = useSchoolDays(schoolId)
  const roster = usePeopleRoster(schoolId)
  const around = rosterLeaveWindow(today)
  const inWindow = month.from >= around.from && month.to <= around.to
  const monthQuery = useSchoolLeave(schoolId, month.from, month.to, isLead && !inWindow)
  const windowQuery = useSchoolLeave(schoolId, around.from, around.to, isLead)
  const leaves = useMemo(() => {
    const byId = new Map((windowQuery.data?.items ?? []).map((l) => [l.leaveId, l]))
    if (!inWindow) for (const l of monthQuery.data?.items ?? []) byId.set(l.leaveId, l)
    return [...byId.values()]
  }, [windowQuery.data, monthQuery.data, inWindow])
  const jobOf = useCallback((staffId: string) => roster.rows.find((r) => r.id === staffId)?.staff.role, [roster.rows])
  const board = useMemo(() => buildLeaveBoard({ leaves, month, today, schoolDays, chip: 'all', jobOf }), [leaves, month, today, schoolDays, jobOf])
  // Waiting requests first, then by start; a search by name or reason.
  const q = (search.q ?? '').trim().toLowerCase()
  const scoped = useMemo(
    () =>
      [...board.rows]
        .sort((a, b) => Number(b.state === 'wait') - Number(a.state === 'wait'))
        .filter((r) => !q || `${r.leave.staffName} ${r.leave.reason ?? ''}`.toLowerCase().includes(q)),
    [board.rows, q],
  )
  const decisions = useLeaveDecisions()
  const [monthsOpen, setMonthsOpen] = useState(false)
  const n = (v: number) => localDigits(v, i18n.language)

  const set = (patch: Partial<LeaveSearch>) => void navigate({ to: '/leave', search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }), replace: true })
  const value = useMemo(() => leaveFilters(search, decodeFilters(search.filters)), [search])
  // Role is offered for the families on staff (the roster on screen), not only this month's requests (#777 QA 14).
  const staffJobs = useMemo(() => roster.rows.filter((r) => r.onStaff).map((r) => r.staff.role), [roster.rows])
  const groups = useMemo(() => leaveGroups(t, scoped, { today, archetype, jobOf, staffJobs, chosen: value }), [t, scoped, today, archetype, jobOf, staffJobs, value])
  const filters = useListFilters(groups, value, (next) => set({ ...LEAVE_LEGACY_CLEARED, filters: encodeFilters(next), sel: undefined }))
  const rows = filters.filter(scoped)
  const selected = search.sel ? board.rows.find((r) => r.leave.leaveId === search.sel) ?? null : null
  const personOf = (staffId: string) => roster.rows.find((r) => r.id === staffId)
  const monthName = (m = month) => monthLabel(m, ne ? 'ne' : 'en')
  const months = useMemo(() => {
    const step = (from: ReturnType<typeof schoolMonthOf>, d: number) => schoolMonthOf(shiftMonth(from, d), kind)
    const now = schoolMonthOf(today, kind)
    const before = [now]
    for (let i = 0; i < 6; i++) before.unshift(step(before[0], -1))
    const after = [step(now, 1)]
    after.push(step(after[0], 1))
    return [...before, ...after].map((m) => ({ value: m.from === now.from ? '' : m.from, label: monthLabel(m, ne ? 'ne' : 'en') }))
  }, [today, kind, ne])
  const pickedMonth = months.find((o) => schoolMonthOf(o.value || today, kind).from === month.from)?.value ?? ''

  if (!schoolId) return null
  const back = { label: t('peopleOverview.title'), ...push({ to: '/', search: {} }) }
  if (!isLead) {
    return (
      <MobilePageFrame chrome={portrait ? 'root' : 'pushed'} title={t('leaveBoard.title')} back={back}>
        <EmptyState size="card" title={t('leaveBoard.leadsOnly')} />
      </MobilePageFrame>
    )
  }

  const failed = windowQuery.isError || (!inWindow && monthQuery.isError)
  const loading = !windowQuery.isSuccess || (!inWindow && !monthQuery.isSuccess)
  const state = failed ? 'error' : loading ? 'loading' : rows.length === 0 ? 'empty' : 'ready'
  const listName = t('phoneLists.leave.list')
  const monthButton = (
    <button type="button" onClick={() => setMonthsOpen(true)} className="inline-flex min-h-11 items-center gap-1 border-0 bg-transparent p-0 text-base font-medium text-[rgb(var(--tint))]">
      {monthName()}
      <ChevronDown className="h-4 w-4" aria-hidden="true" />
      <span className="sr-only">{t('leaveBoard.phone.pickMonth')}</span>
    </button>
  )
  const range = (a: string, b: string) => (a.slice(0, 10) === b.slice(0, 10) ? format(a, 'monthDay') : formatRange(a, b, 'monthDay'))

  return (
    <MobilePageFrame
      chrome={portrait ? 'root' : 'pushed'}
      title={t('leaveBoard.title')}
      subtitle={portrait ? undefined : monthButton}
      back={back}
      trailing={
        isAdmin ? (
          <Button variant="ghost" size="icon" aria-label={t('leaveBoard.record.open')} onClick={() => set({ rec: true, sel: undefined })}>
            <Plus className="h-5 w-5" aria-hidden="true" />
          </Button>
        ) : undefined
      }
      accessory={
        <ListToolbar
          listName={listName}
          search={search.q ?? ''}
          onSearch={(next) => set({ q: next || undefined, sel: undefined })}
          debounceMs={0}
          minChars={1}
          chips={filters.chips}
          onRemoveChip={filters.remove}
          onOpenFilters={filters.openSheet}
        />
      }
    >
      {portrait && monthButton}
      {state === 'empty' && (filters.on || !!q) ? (
        <ListFilterEmpty listName={listName} onClear={() => set({ ...LEAVE_LEGACY_CLEARED, q: undefined, filters: undefined, sel: undefined })} />
      ) : state !== 'ready' ? (
        <MobileCardList
          items={[]}
          getKey={() => ''}
          renderRow={() => <MobileCardRow title="" />}
          state={state}
          errorTitle={t('leaveBoard.error')}
          onRetry={() => {
            void windowQuery.refetch()
            if (!inWindow) void monthQuery.refetch()
          }}
          empty={{ title: t('leaveBoard.empty.filtered') }}
        />
      ) : (
        <GroupedList aria-label={t('leaveBoard.table.caption')}>
          {rows.map((r) => {
            const l = r.leave
            const rooms = personOf(l.staffId)?.teaching.classrooms.length ?? 0
            return (
              <MobileCardRow
                key={l.leaveId}
                leading={<RowInitials name={l.staffName} />}
                title={l.staffName}
                meta={
                  <>
                    <span className="block truncate">{[t(leaveTypeKey(l.leaveType, archetype)), range(l.startDate, l.endDate), t('leaveBoard.table.days', { count: r.days, n: n(r.days) })].join(' · ')}</span>
                    {r.state === 'wait' && rooms > 0 && <span className="block truncate text-[rgb(var(--state-warning-fg))]">{t('leaveBoard.phone.cover', { count: rooms, n: n(rooms) })}</span>}
                  </>
                }
                trailing={<StatusBadge tone={STATE_TONE[r.state]} size="sm">{t(`leaveBoard.state.${r.state}`)}</StatusBadge>}
                onPress={() => set({ sel: l.leaveId })}
              />
            )
          })}
        </GroupedList>
      )}

      <LeaveDecisionSheet
        decision={selected}
        person={selected ? personOf(selected.leave.staffId) : undefined}
        canDecide={isAdmin}
        busy={!!selected && decisions.busy === selected.leave.leaveId}
        today={today}
        schoolDays={schoolDays}
        yearStart={roster.yearStart}
        onClose={() => set({ sel: undefined })}
        onApprove={() => selected && decisions.approve(selected, () => set({ sel: undefined }))}
        onTurnDown={(reason) => selected && decisions.turnDown(selected, reason, () => set({ sel: undefined }))}
        onCancel={(reason) => selected && decisions.cancel(selected, reason, () => set({ sel: undefined }))}
      />
      <FilterSheet
        open={filters.open}
        onClose={filters.closeSheet}
        sections={filters.sections}
        value={filters.value}
        onApply={filters.apply}
        resultCount={(draft) => filters.filter(scoped, draft).length}
      />
      <PickerSheet
        open={monthsOpen}
        onClose={() => setMonthsOpen(false)}
        title={t('leaveBoard.phone.pickMonth')}
        options={months}
        value={pickedMonth}
        onSelect={(v) => set({ month: v || undefined, sel: undefined })}
      />
    </MobilePageFrame>
  )
}
