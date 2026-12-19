/**
 * The Leave board's table sheet (P6, plan §7 "Leave requests and the board").
 * Whoever decides leave (manage:staff: the principal and an organization
 * admin) reads Person · Dates and days · Type · Also away those days · Asked,
 * with Waiting on you · Coming up · Earlier, filters Type, Department and
 * month, and ticks requests to Approve them together when none overlaps. A
 * vice principal reads Person · Dates · Type · Status with Coming up ·
 * Earlier, Type and month, and decides nothing. No inline row action: a row
 * opens the Decide panel, so who else is away is seen before any answer.
 */
import { Check } from 'lucide-react'
import { Who, type SheetChoice, type SheetColumn, type SheetColumns, type TableSheet } from '@edforge/ui'
import { bulkApproveBlock, type LeaveRow, type PersonRow } from '../../lib/people'
import { StaffAvatar } from '../people-ui/StaffAvatar'
import { AlsoAway, Asked, LeaveDates, LeaveStatus, LeaveTypeWord, PhoneLeaveSub } from './leave-cells'

type T = (key: string, options?: Record<string, unknown>) => string

export interface LeaveSheetOptions {
  t: T
  /** manage:staff (useStaffRights().canDecideLeave). */
  decides: boolean
  today: string
  personOf: (staffId: string) => PersonRow | undefined
  jobOf: (staffId: string) => string
  types: readonly SheetChoice[]
  departments: readonly SheetChoice[]
  /** The months to pick, the month on show by default under `monthAll`. */
  months: readonly SheetChoice[]
  monthAll: string
  onApprove: (rows: readonly LeaveRow[]) => void
  /** The phone's list is the frame's: no search, chips or filters. */
  phone?: boolean
}

export function leaveSheet(o: LeaveSheetOptions): TableSheet<LeaveRow> {
  const { t, decides } = o
  const face = (r: LeaveRow) => <StaffAvatar decorative name={r.leave.staffName || '?'} staffId={r.leave.staffId} photoUrl={o.personOf(r.leave.staffId)?.staff.photoUrl} size="md" />
  const type: SheetColumn<LeaveRow> = { id: 'type', label: t('leaveBoard.sheet.type'), cell: (r) => <LeaveTypeWord row={r} /> }
  const columns: SheetColumns<LeaveRow> = decides
    ? [
        { id: 'dates', label: t('leaveBoard.sheet.datesDays'), cell: (r) => <LeaveDates row={r} withDays />, sortKey: 'start', sortValue: (r) => r.leave.startDate },
        type,
        { id: 'away', label: t('leaveBoard.sheet.alsoAway'), cell: (r) => <AlsoAway row={r} />, sortKey: 'away', sortValue: (r) => r.overlaps },
        { id: 'asked', label: t('leaveBoard.sheet.asked'), cell: (r) => <Asked row={r} today={o.today} /> },
      ]
    : [
        { id: 'dates', label: t('leaveBoard.sheet.dates'), cell: (r) => <LeaveDates row={r} />, sortKey: 'start', sortValue: (r) => r.leave.startDate },
        type,
        { id: 'status', label: t('leaveBoard.sheet.status'), cell: (r) => <LeaveStatus row={r} /> },
      ]
  const approve = {
    id: 'approve',
    label: (count: number) => t('leaveBoard.sheet.approve', { count }),
    icon: <Check className="h-4 w-4" aria-hidden="true" />,
    primary: true,
    disabledReason: (rows: readonly LeaveRow[]) => {
      const block = bulkApproveBlock(rows)
      return block ? t(`leaveBoard.sheet.block.${block}`) : undefined
    },
    run: (rows: readonly LeaveRow[]) => o.onApprove(rows),
  }
  return {
    id: `people.leave.${decides ? 'decider' : 'viewer'}`,
    job: decides
      ? { brings: 'Clear what waits on them, and keep enough staff in on each day', decides: 'Approve or decline, given who else is away that day', next: 'Open a request and decide it, or approve several that do not overlap' }
      : { brings: 'See who is away and plan cover', decides: 'Who to cover for whom', next: 'Open a request to read it' },
    label: t('leaveBoard.sheet.label'),
    noun: t('leaveBoard.sheet.noun'),
    rowId: (r) => r.leave.leaveId,
    lead: {
      id: 'person',
      label: t('leaveBoard.sheet.person'),
      name: (r) => r.leave.staffName,
      cell: (r) => <Who face={face(r)} name={r.leave.staffName} sub={o.jobOf(r.leave.staffId)} />,
      sortKey: 'name',
      sortValue: (r) => r.leave.staffName,
    },
    columns,
    phone: {
      face,
      title: (r) => r.leave.staffName,
      sub: (r) => <PhoneLeaveSub row={r} today={o.today} />,
      value: (r) => (r.state === 'wait' ? <LeaveStatus row={r} /> : null),
    },
    card: {
      who: (r) => <Who face={face(r)} name={r.leave.staffName} sub={o.jobOf(r.leave.staffId)} />,
      foot: (r) => (
        <span className="flex flex-wrap items-center justify-between gap-2">
          <LeaveDates row={r} />
          {decides ? <LeaveTypeWord row={r} /> : <LeaveStatus row={r} />}
        </span>
      ),
    },
    search: o.phone ? false : { placeholder: t('leaveBoard.sheet.search') },
    presets: o.phone ? undefined : {
      key: 'show',
      all: t('leaveBoard.sheet.all'),
      allAt: 'last',
      choices: [...(decides ? [{ value: 'wait', label: t('leaveBoard.sheet.preset.wait') }] : []), { value: 'soon', label: t('leaveBoard.sheet.preset.soon') }, { value: 'past', label: t('leaveBoard.sheet.preset.past') }],
    },
    filters: o.phone ? undefined : [
      { key: 'type', label: t('leaveBoard.sheet.type'), all: t('leaveBoard.sheet.anyType'), choices: o.types },
      ...(decides && o.departments.length ? [{ key: 'dept', label: t('leaveBoard.sheet.department'), all: t('leaveBoard.sheet.everyone'), choices: o.departments }] : []),
      { key: 'month', label: t('leaveBoard.sheet.month'), all: o.monthAll, choices: o.months },
    ],
    bulk: decides ? [approve] : undefined,
    rowTap: 'quick',
    quickLook: ['Reason', 'Days taken this year by type', 'Classes those days', 'Who else is away', ...(decides ? ['Approve', 'Turn down'] : [])],
  }
}
