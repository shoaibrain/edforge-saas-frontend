/**
 * The Students fixture (FS-13): the review's Students table rows and its four
 * table sheets (admin, principal, teacher, accountant), drawn through the kit
 * so the dev page can be compared with screens/shell/table/students.html case
 * by case. Names and figures are the review's own.
 */
import type { ReactNode } from 'react'
import { Download, MessageSquare, Users } from 'lucide-react'
import { Avatar, Who, cn, type TableSheet } from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'

export type Persona = 'admin' | 'principal' | 'teacher' | 'accountant'
type Status = 'in' | 'late' | 'absent' | 'unmarked'
type Fee = { kind: 'paid' } | { kind: 'due'; amount: number } | { kind: 'late'; amount: number; days: number }

export interface StudentRow {
  i: number
  name: string
  cls: string
  sr: string
  status: Status
  fee: Fee
  guardian: string
  phone: string
}

const FN = ['Aarav', 'Anu', 'Aayush', 'Bipana', 'Bibek', 'Prakriti', 'Dipesh', 'Kritika', 'Ishan', 'Nisha', 'Rohan', 'Sneha', 'Sujal', 'Pooja', 'Utsav', 'Samikshya', 'Aarati', 'Niraj', 'Ritika', 'Saugat']
const LN = ['Sharma', 'Sharma', 'Gurung', 'Thapa', 'Rai', 'Shrestha', 'Tamang', 'KC', 'Lama', 'Bhandari', 'Magar', 'Adhikari', 'Poudel', 'Karki', 'Joshi', 'Basnet', 'Khadka', 'Maharjan', 'Ghimire', 'Pun']
const GF = ['Sarita', 'Sarita', 'Maya', 'Sunil', 'Kamala', 'Prakash', 'Bimala', 'Hari', 'Gita', 'Rajendra']
const CLS = ['6 B', '3 A', '7 B', '8 A', '9 A', '10 A', '7 B', '8 A', '8 A', '5 A', '8 A', '6 A', '9 A', '4 B', '10 A', '7 B', '6 C', '9 B', '7 B', '10 A']
export const TEACH = ['7 B', '8 A', '9 A', '10 A']
const ST: Status[] = ['in', 'in', 'in', 'late', 'in', 'in', 'absent', 'in', 'absent', 'unmarked', 'in', 'in', 'in', 'in', 'absent', 'in', 'in', 'late', 'in', 'in']
const FEE: Fee[] = [
  { kind: 'late', amount: 4500, days: 12 }, { kind: 'paid' }, { kind: 'due', amount: 3200 }, { kind: 'paid' }, { kind: 'late', amount: 6800, days: 9 },
  { kind: 'paid' }, { kind: 'due', amount: 4500 }, { kind: 'paid' }, { kind: 'paid' }, { kind: 'due', amount: 2800 },
  { kind: 'paid' }, { kind: 'late', amount: 3200, days: 4 }, { kind: 'paid' }, { kind: 'paid' }, { kind: 'due', amount: 5600 },
  { kind: 'paid' }, { kind: 'paid' }, { kind: 'paid' }, { kind: 'due', amount: 4500 }, { kind: 'paid' },
]

export const STUDENTS: StudentRow[] = FN.map((fn, i) => ({
  i,
  name: `${fn} ${LN[i]}`,
  cls: CLS[i]!,
  sr: `2081-${String(412 + i * 37).padStart(4, '0')}`,
  status: ST[i]!,
  fee: FEE[i]!,
  guardian: `${GF[i % GF.length]} ${LN[i]}`,
  phone: i < 2 ? '412' : String(400 + ((i * 53) % 600)).slice(-3),
}))

/** The review's `big` case: a school of 2,412, the review's twenty names over and over (FS-15). */
export const MANY_STUDENTS: StudentRow[] = Array.from({ length: 2412 }, (_, k) => {
  const r = STUDENTS[k % STUDENTS.length]!
  return k < STUDENTS.length ? r : { ...r, i: k, sr: `2081-${String(412 + k * 37).padStart(4, '0')}` }
})

const npr = (n: number) => `NPR ${n.toLocaleString('en-IN')}`

function Badge({ tone, children }: { tone: 'warning' | 'danger'; children: ReactNode }) {
  return (
    <span className={cn('inline-flex h-6 items-center whitespace-nowrap rounded-md pe-2 ps-1.5 text-xs font-semibold', tone === 'warning' ? 'bg-state-warning-bg text-state-warning-fg' : 'bg-state-danger-bg text-state-danger-fg')}>
      {children}
    </span>
  )
}

function today(r: StudentRow): ReactNode {
  if (r.status === 'late') return <Badge tone="warning">Late, 10:05 AM</Badge>
  if (r.status === 'absent') return <Badge tone="danger">Absent</Badge>
  return <span className="text-text-secondary">{r.status === 'in' ? 'In' : 'Not marked'}</span>
}

function fees(r: StudentRow): ReactNode {
  if (r.fee.kind === 'paid') return <span className="text-text-secondary">Paid up</span>
  if (r.fee.kind === 'due')
    return (
      <span>
        <b className="whitespace-nowrap font-semibold tabular-nums">{npr(r.fee.amount)}</b> <span className="whitespace-nowrap text-text-secondary">due 20 Poush</span>
      </span>
    )
  return (
    <span className="text-state-warning-fg">
      <b className="whitespace-nowrap font-semibold tabular-nums">{npr(r.fee.amount)}</b> <span className="whitespace-nowrap">{r.fee.days} days late</span>
    </span>
  )
}

/** The student's picture: a stable id per fixture row seeds today's avatar (R-63), as a real studentId would. */
export const pictureOf = (i: number) => avatarUrl('student', `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`)

const face = (r: StudentRow) => <Avatar name={r.name} src={pictureOf(r.i)} size="md" decorative className="flex-none" />

const GRADES = ['3', '4', '5', '6', '7', '8', '9', '10'].map((g) => ({ value: g, label: `Grade ${g}` }))

export function studentSheet(persona: Persona): TableSheet<StudentRow> {
  const teacher = persona === 'teacher'
  const acct = persona === 'accountant'
  const seeFees = persona === 'admin' || acct
  const lead = {
    id: 'student',
    label: 'Student',
    name: (r: StudentRow) => r.name,
    cell: (r: StudentRow) => <Who face={face(r)} name={r.name} sub={`SR ${r.sr}`} />,
    sortKey: 'name',
    sortValue: (r: StudentRow) => r.name,
  }
  const cls = { id: 'class', label: 'Class', cell: (r: StudentRow) => r.cls, sortKey: 'class', sortValue: (r: StudentRow) => r.cls }
  const attendance = { id: 'today', label: 'Attendance', cell: today }
  const fee = { id: 'fees', label: 'Fees', cell: fees }
  const guardian = {
    id: 'guardian',
    label: 'Guardian',
    quiet: true,
    besideHidden: true,
    cell: (r: StudentRow) => (
      <>
        {r.guardian} <span className="tabular-nums">· •• {r.phone}</span>
      </>
    ),
  }
  const base = {
    label: 'Students',
    noun: 'students',
    rowId: (r: StudentRow) => String(r.i),
    lead,
    search: { placeholder: 'Name, student ID or guardian' },
    filters: [{ key: 'grade', label: teacher ? 'Class' : 'Grade', all: 'All', choices: teacher ? TEACH.map((c) => ({ value: c, label: c })) : GRADES }],
    phone: {
      face: (r: StudentRow) => face(r),
      title: (r: StudentRow) => r.name,
      sub: (r: StudentRow) => `Grade ${r.cls}`,
      value: acct ? fees : today,
    },
    card: { who: (r: StudentRow) => <Who face={face(r)} name={r.name} sub={`Grade ${r.cls}`} />, foot: (r: StudentRow) => <>{!acct && today(r)}{seeFees && fees(r)}</> },
    bulk: [
      { id: 'download', label: () => 'Download as a spreadsheet', icon: <Download className="h-4 w-4" aria-hidden="true" />, run: () => undefined },
      { id: 'group', label: () => 'Add to a group', icon: <Users className="h-4 w-4" aria-hidden="true" />, run: () => undefined },
      {
        id: 'message',
        label: (n: number) => (n === 1 || n > 20 ? 'Message their guardians' : `Message ${n} guardians`),
        icon: <MessageSquare className="h-4 w-4" aria-hidden="true" />,
        primary: true,
        run: () => undefined,
      },
    ],
    rowTap: 'quick' as const,
  }
  if (acct) {
    return {
      ...base,
      id: 'shell.students.accountant',
      job: { brings: 'Who owes the school, and how late.', decides: 'Whom to remind first and whose payment to take.', next: 'Remind guardians or take a payment.' },
      columns: [cls, fee, guardian],
      presets: { key: 'fees', all: 'All', choices: [{ value: 'paid', label: 'Paid up' }, { value: 'due', label: 'Due' }], alert: { value: 'late', label: 'Late' } },
      quickLook: ['Fees and the last payment', 'Guardian and how they pay', 'Remind about fees'],
    }
  }
  const presets = { key: 'status', all: 'All', choices: [{ value: 'in', label: 'In' }, { value: 'late', label: 'Late' }, { value: 'absent', label: 'Absent' }, { value: 'unmarked', label: 'Not marked' }] }
  if (teacher) {
    return {
      ...base,
      id: 'shell.students.teacher',
      job: { brings: 'Their own four classes this morning.', decides: 'Who is away or late, and whose family to call.', next: 'Message a guardian, open a student.' },
      columns: [cls, attendance, guardian],
      presets,
      quickLook: ['Today and this term', 'Guardian', 'Message the guardian'],
    }
  }
  return {
    ...base,
    id: `shell.students.${persona}`,
    job: { brings: 'The whole school today.', decides: 'Who needs a call: away, late, behind on fees.', next: 'Message the guardians of the students they picked.' },
    columns: seeFees ? [cls, attendance, fee, guardian] : [cls, attendance, guardian],
    presets,
    quickLook: ['Today and this term', ...(seeFees ? ['Fees'] : []), 'Guardian and family', 'Bus'],
  }
}

/** The preset counts the review shows; they add up (DT-1). */
export function studentCounts(persona: Persona, big: boolean): { counts: Record<string, number>; total: number } {
  if (persona === 'accountant') return { counts: { '': 438, paid: 312, due: 126, late: 12 }, total: 438 }
  if (persona === 'teacher') return { counts: { '': 132, in: 121, late: 2, absent: 9, unmarked: 0 }, total: 132 }
  return big
    ? { counts: { '': 2412, in: 2214, late: 38, absent: 151, unmarked: 9 }, total: 2412 }
    : { counts: { '': 438, in: 404, late: 6, absent: 26, unmarked: 2 }, total: 438 }
}
