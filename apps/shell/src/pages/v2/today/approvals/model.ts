/**
 * What waits for a leader, as the approved panel words it (shell/today/approvals):
 * the inbox's items in the drawn groups, each with the decision it offers. An
 * item the panel can't decide safely in one tap opens its own page instead.
 */
import { formatSchoolDate } from '@edforge/date-utils'
import type { ApprovalInboxItemDto, ApprovalInboxKind } from '@aibrains/shared-types'

export type GroupKey = 'staff' | 'students' | 'money' | 'results'

export const GROUPS: ReadonlyArray<{ key: GroupKey; kind: ApprovalInboxKind; title: string; unread: string }> = [
  { key: 'staff', kind: 'staff_leave', title: 'Staff leave', unread: 'staff leave' },
  { key: 'students', kind: 'student_leave', title: 'Student leave', unread: 'student leave' },
  { key: 'money', kind: 'finance', title: 'Money', unread: 'payment plans and refunds' },
  { key: 'results', kind: 'results_publish', title: 'Results', unread: 'results' },
]

export interface Send {
  method: 'POST' | 'PATCH'
  path: string
  body: Record<string, unknown>
}

export interface Row {
  id: string
  group: GroupKey
  /** Who asked, or what waits. */
  title: string
  sub: string
  /** The person, for a face and for "Why, for Richard". */
  person?: { name: string; kind: 'staff' | 'student' }
  amount?: { value: number; currency: string }
  /** The student the money is for, named from their record before it can be approved. */
  studentId?: string
  approve?: { label: string; send: Send; done: string }
  decline?: { send: (note: string) => Send; done: string; reader: string }
  /** Decided on its own page. */
  link?: { to: 'exam' | 'accounts'; params?: Record<string, string>; label: string }
  /** What it is due by, for the order within a group. */
  due: string
}

const day = (d: string) => `${new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))}, ${formatSchoolDate(d, 'monthDay')}`
const count = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

function dates(from: string, to: string, days: number, today: string): string {
  const one = (d: string) => (d === today ? 'today' : day(d))
  if (from === to) return `${one(from)}, ${count(days)}`
  // Two days are both named; days apart with no school between them are counted as school days.
  if (days === 2) return `${one(from)} and ${day(to)}, ${Date.parse(to) - Date.parse(from) > 86_400_000 ? '2 school days' : count(days)}`
  return `${one(from)} to ${day(to)}, ${count(days)}`
}

const LEAVE_WORD: Record<string, string> = {
  annual: 'Annual leave', sick: 'Sick leave', personal: 'Personal leave', casual: 'Casual leave',
  maternity: 'Maternity leave', paternity: 'Paternity leave', bereavement: 'Bereavement leave',
  professional_development: 'Training', unpaid: 'Unpaid leave',
}
const CATEGORY_WORD: Record<string, string> = { sick: 'Sick', family: 'Family', travel: 'Travel', other: 'Leave' }

const MONEY_WORD: Record<string, { title: string; approve: string }> = {
  refund: { title: 'Refund', approve: 'Approve the refund' },
  instalment_plan: { title: 'Payment plan', approve: 'Approve the plan' },
  credit_note: { title: 'Credit note', approve: 'Approve the credit note' },
  invoice_void: { title: 'Cancel an invoice', approve: 'Approve' },
  payment_void: { title: 'Cancel a payment', approve: 'Approve' },
}

const staffPaths = /^\/staff\/[^/]+\/leave\/[^/]+\/(approve|reject)$/

export function rowOf(item: ApprovalInboxItemDto, today: string): Row | null {
  const base = { id: item.id, due: item.since ?? '' }
  if (item.staffLeave) {
    const l = item.staffLeave
    const first = l.staffName.split(' ')[0]
    const word = LEAVE_WORD[l.leaveType] ?? 'Leave'
    const { approve, reject } = item
    return {
      ...base, group: 'staff', due: l.startDate, title: l.staffName,
      sub: `${word} · ${dates(l.startDate, l.endDate, l.totalDays, today)}`,
      person: { name: l.staffName, kind: 'staff' },
      // The server has named these routes wrong before (edforge#2406): only the leave's own two are sent.
      approve: approve && staffPaths.test(approve.path) ? { label: `Approve ${count(l.totalDays)}`, send: { method: 'PATCH', path: approve.path, body: {} }, done: `Approved ${l.staffName}’s ${count(l.totalDays)}.` } : undefined,
      decline: reject && staffPaths.test(reject.path) ? { send: (note) => ({ method: 'PATCH', path: reject.path, body: { rejectionReason: note } }), done: `Declined ${l.staffName}’s leave.`, reader: first } : undefined,
    }
  }
  if (item.studentLeave) {
    const l = item.studentLeave
    const name = l.studentName ?? 'Student'
    const { approve, reject } = item
    return {
      ...base, group: 'students', due: l.fromDate, title: name,
      sub: `${CATEGORY_WORD[l.category] ?? 'Leave'} · ${dates(l.fromDate, l.toDate, l.days, today)}`,
      person: { name, kind: 'student' },
      approve: approve ? { label: `Approve ${count(l.days)}`, send: { method: approve.method, path: approve.path, body: approve.body ?? {} }, done: `Approved ${name}’s ${count(l.days)}.` } : undefined,
      decline: reject ? { send: (note) => ({ method: reject.method, path: reject.path, body: { ...reject.body, note } }), done: `Declined ${name}’s leave.`, reader: 'the family' } : undefined,
    }
  }
  if (item.finance) {
    const f = item.finance
    const amount = f.amount !== undefined && f.currency ? { value: f.amount, currency: f.currency } : undefined
    const word = MONEY_WORD[f.type]
    // A fee agreement is activated against its version and the invoices it covers, which only its page shows.
    if (!word) return { ...base, group: 'money', title: 'Fee agreement', sub: f.summary ?? '', studentId: f.studentIds?.[0], link: { to: 'accounts', label: 'Open in Finance' } }
    const { approve, reject } = item
    return {
      ...base, group: 'money', title: word.title, sub: f.summary ?? '', amount, studentId: f.studentIds?.[0],
      approve: approve ? { label: word.approve, send: { method: approve.method, path: approve.path, body: {} }, done: `Approved: ${word.title.toLowerCase()}.` } : undefined,
      decline: reject ? { send: (note) => ({ method: reject.method, path: reject.path, body: { reason: note } }), done: `Declined: ${word.title.toLowerCase()}.`, reader: 'whoever asked' } : undefined,
    }
  }
  if (item.results) {
    return { ...base, group: 'results', due: item.results.endDate ?? base.due, title: `${item.results.examName} results are ready`, sub: '', link: { to: 'exam', params: { examId: item.id }, label: 'Check and publish in Results' } }
  }
  // Guardian forms to close aren't drawn on this panel.
  return null
}

export function rowsOf(items: readonly ApprovalInboxItemDto[], today: string, money: boolean): Row[] {
  return items
    .flatMap((i) => rowOf(i, today) ?? [])
    .filter((r) => money || r.group !== 'money')
    .sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title))
}

const list = (words: readonly string[]) => (words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`)

/** "Payment plans and refunds aren’t counted until they load". */
export function uncounted(unread: readonly string[]): string {
  const words = list(unread)
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} ${unread.length > 1 || words.endsWith('refunds') ? 'aren’t' : 'isn’t'} counted until ${unread.length > 1 || words.endsWith('refunds') ? 'they load' : 'it loads'}`
}
