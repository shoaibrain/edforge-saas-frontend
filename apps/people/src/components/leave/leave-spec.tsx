/**
 * The Leave list as a ListSpec (#790 S8-08): Person, When, Type, Classrooms
 * and the answer. Type gives way to Quick look (priority 2), Classrooms is
 * dropped on a tablet too (priority 3); who, when and the answer always show.
 * The phone keeps its own rows (PhoneLeave) and the same page in the URL.
 */
import type { FieldSpec, ListSpec } from '@edforge/ui'
import type { LeaveRow } from '../../lib/people'
import { LeaveAnswer, LeaveClasses, LeavePerson, LeaveType, LeaveWhen, type LeaveAnswerProps } from './leave-cells'

type T = (key: string, options?: Record<string, unknown>) => string

export interface LeaveSpecContext extends Omit<LeaveAnswerProps, 'row'> {
  /** Classrooms the person teaches; null when they don't teach. */
  classesOf: (staffId: string) => number | null
  /** The person's photo (`/staff/{id}/photo?v=…`), from the roster. */
  photoOf?: (staffId: string) => string | undefined
}

/** The request opens in the board's quick look. */
const leaveHref = (row: LeaveRow) => `/people/leave?f=all&sel=${encodeURIComponent(row.leave.leaveId)}`

export function leaveListSpec(t: T, ctx: LeaveSpecContext): ListSpec<LeaveRow> {
  const { classesOf, photoOf, ...answer } = ctx
  const fields: FieldSpec<LeaveRow>[] = [
    { id: 'person', label: t('leaveBoard.table.person'), value: (r) => <LeavePerson row={r} photoUrl={photoOf?.(r.leave.staffId)} />, text: (r) => r.leave.staffName, card: 'title', priority: 1, column: { className: 'max-w-64' } },
    { id: 'when', label: t('leaveBoard.table.when'), value: (r) => <LeaveWhen row={r} />, text: (r) => r.leave.startDate, card: 'meta', priority: 1 },
    { id: 'type', label: t('leaveBoard.table.type'), value: (r) => <LeaveType row={r} />, text: (r) => r.leave.leaveType, card: 'none', priority: 2 },
    { id: 'classes', label: t('leaveBoard.table.classes'), value: (r) => <LeaveClasses rooms={classesOf(r.leave.staffId)} />, card: 'none', priority: 3 },
    { id: 'answer', label: t('leaveBoard.table.answer'), value: (r) => <LeaveAnswer row={r} {...answer} />, text: (r) => r.state, card: 'trailing', priority: 1, column: { align: 'end' } },
  ]
  return {
    id: 'people.leave',
    fields,
    rowId: (r) => r.leave.leaveId,
    rowHref: leaveHref,
    quickLook: { width: 384 },
    empty: { title: t('leaveBoard.empty.wait') },
  }
}
