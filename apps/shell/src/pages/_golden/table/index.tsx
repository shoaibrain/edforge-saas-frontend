/**
 * The Table golden page: the admin's student list (modules/academics/students/list.html,
 * design 2.0.1), Alder Ridge sample school. Presets and counts are the locked screen's.
 */
import { useCallback, useMemo, useState } from 'react'
import { Avatar, DataTable, useListSelection, useTableUrlState, type ListSearch, type TableSheet } from '@edforge/ui'

interface Student {
  id: string
  name: string
  sid: string
  grade: number
  sec: string
  parent: string
  att: number
  status: 'active' | 'review' | 'left'
  joined?: string
}

const STUDENTS: Student[] = [
  { id: 's1', name: 'Ethan Carter', sid: 'ID 2024-0412', grade: 8, sec: 'B', parent: 'Sarah Carter', att: 96, status: 'active' },
  { id: 's2', name: 'Ryan Bennett', sid: 'ID 2023-0486', grade: 8, sec: 'A', parent: 'Harold Bennett', att: 92, status: 'active' },
  { id: 's3', name: 'Chloe Greene', sid: 'ID 2024-0523', grade: 9, sec: 'A', parent: 'Monica Greene', att: 88, status: 'active' },
  { id: 's4', name: 'Nina Turner', sid: 'ID 2026-0597', grade: 10, sec: 'B', parent: 'Patrick Turner', att: 99, status: 'active', joined: 'Aug 24' },
  { id: 's5', name: 'Kyle Rivera', sid: 'ID 2020-0634', grade: 7, sec: 'A', parent: 'Laura Rivera', att: 74, status: 'active' },
  { id: 's6', name: 'Grace Sullivan', sid: 'ID 2021-0671', grade: 11, sec: 'A', parent: 'Richard Sullivan', att: 95, status: 'review' },
  { id: 's7', name: 'Dylan Brooks', sid: 'ID 2022-0708', grade: 10, sec: 'A', parent: 'Karen Brooks', att: 91, status: 'active' },
  { id: 's8', name: 'Susanna Lindgren', sid: 'ID 2023-0745', grade: 9, sec: 'B', parent: 'Brian Lindgren', att: 83, status: 'active' },
]

const COUNTS = { '': 438, review: 4, new: 62, left: 3, dup: 3, absent: 6 }

const sheet: TableSheet<Student> = {
  id: 'academics.students.admin',
  job: { brings: 'Who is enrolled', decides: 'Whose record needs a look', next: 'Open the record' },
  label: 'Students',
  noun: 'students',
  rowId: (s) => s.id,
  lead: { id: 'student', label: 'Student', name: (s) => s.name, cell: (s) => s.name },
  columns: [
    { id: 'class', label: 'Class', cell: (s) => `${s.grade} ${s.sec}` },
    { id: 'parent', label: 'Parent', cell: (s) => s.parent, quiet: true, besideHidden: true },
    { id: 'attendance', label: 'Attendance', cell: (s) => `${s.att}%`, align: 'end' },
  ],
  phone: {
    face: (s) => <Avatar name={s.name} size="md" />,
    title: (s) => s.name,
    sub: (s) => `Grade ${s.grade} ${s.sec}${s.status === 'review' ? ' · Needs review' : s.status === 'left' ? ' · Left' : ''}`,
    value: (s) => `${s.att}%`,
  },
  search: { placeholder: 'Name, ID or parent' },
  presets: {
    key: 'status',
    all: 'All',
    choices: [
      { value: 'review', label: 'Needs review' },
      { value: 'new', label: 'New' },
      { value: 'left', label: 'Left' },
      { value: 'dup', label: 'To fix' },
    ],
    alert: { value: 'absent', label: 'Absent 5+ days' },
  },
  rowTap: 'record',
}

function matches(s: Student, preset: string | undefined, q: string | undefined) {
  if (q && !`${s.name} ${s.sid} ${s.parent}`.toLowerCase().includes(q.toLowerCase())) return false
  if (preset === 'review') return s.status === 'review'
  if (preset === 'left') return s.status === 'left'
  if (preset === 'new') return !!s.joined
  if (preset === 'absent') return s.att < 80
  if (preset === 'dup') return false
  return true
}

export default function TableGolden() {
  const [search, setSearch] = useState<Record<string, unknown>>({})
  const navigate = useCallback((next: ListSearch) => {
    setSearch((prev) => {
      const merged: Record<string, unknown> = { ...prev, ...next }
      for (const k of Object.keys(merged)) if (merged[k] === undefined) delete merged[k]
      return merged
    })
  }, [])
  const url = useTableUrlState(search, navigate, sheet)
  const rows = useMemo(() => STUDENTS.filter((s) => matches(s, url.preset, url.query.q)), [url.preset, url.query.q])
  const selection = useListSelection({ pageIds: rows.map((r) => r.id), total: 438 })
  return (
    <div className="px-8 pb-12 touch:px-6 phone:px-4">
      <h1 className="m-0 font-[family-name:var(--font-display)] text-3xl font-bold leading-9 tracking-[-0.02em] phone:text-phone-title1 phone:leading-8.5">Students</h1>
      <p className="mb-4 mt-1 text-sm leading-5 text-text-secondary">438 students · Winter term</p>
      <DataTable sheet={sheet} rows={rows} url={url} counts={COUNTS} total={438} selection={selection} searchDebounceMs={0} />
    </div>
  )
}
