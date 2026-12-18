import { useCallback, useState } from 'react'
import { useListSelection } from '../../data-table/list-selection'
import type { ListSearch } from '../../data-table/list-url'
import { DataTable, type DataTableProps } from '../DataTable'
import type { BulkScope, TableSheet } from '../sheet'
import { useTableUrlState } from '../url-state'

export interface Pupil {
  id: string
  name: string
  grade: string
  status: 'in' | 'absent'
  guardian: string
}

export const PUPILS: Pupil[] = [
  { id: 'p1', name: 'Aarav Sharma', grade: '6', status: 'in', guardian: 'Ramesh Sharma' },
  { id: 'p2', name: 'Bina Gurung', grade: '7', status: 'absent', guardian: 'Maya Gurung' },
  { id: 'p3', name: 'Chiran Thapa', grade: '6', status: 'in', guardian: 'Hari Thapa' },
  { id: 'p4', name: 'Diya Rai', grade: '7', status: 'in', guardian: 'Sita Rai' },
  { id: 'p5', name: 'Eshan Karki', grade: '6', status: 'absent', guardian: 'Gopal Karki' },
]

export const ran: { action: string; ids: string[]; scope: BulkScope }[] = []

export const pupilSheet: TableSheet<Pupil> = {
  id: 'test.pupils',
  job: { brings: 'Who is in', decides: 'Whom to call', next: 'Message guardians' },
  label: 'Students',
  noun: 'students',
  rowId: (p) => p.id,
  lead: { id: 'student', label: 'Student', name: (p) => p.name, cell: (p) => <b>{p.name}</b>, sortKey: 'name', sortValue: (p) => p.name },
  columns: [
    { id: 'grade', label: 'Class', cell: (p) => `Grade ${p.grade}`, sortKey: 'grade', sortValue: (p) => Number(p.grade) },
    { id: 'status', label: 'Today', cell: (p) => (p.status === 'in' ? 'In' : 'Absent') },
    { id: 'guardian', label: 'Guardian', cell: (p) => p.guardian, quiet: true, besideHidden: true },
  ],
  phone: { title: (p) => p.name, sub: (p) => `Grade ${p.grade}`, value: (p) => (p.status === 'in' ? 'In' : 'Absent') },
  card: { who: (p) => <b>{p.name}</b>, foot: (p) => `Grade ${p.grade}` },
  search: { placeholder: 'Search by name' },
  presets: { key: 'status', all: 'All', choices: [{ value: 'in', label: 'In' }, { value: 'absent', label: 'Absent' }] },
  filters: [{ key: 'grade', label: 'Class', all: 'All', choices: [{ value: '6', label: 'Grade 6' }, { value: '7', label: 'Grade 7' }] }],
  bulk: [
    { id: 'download', label: () => 'Download', run: (rows, scope) => ran.push({ action: 'download', ids: rows.map((r) => r.id), scope }) },
    { id: 'message', label: (n) => `Message ${n} guardians`, primary: true, run: (rows, scope) => ran.push({ action: 'message', ids: rows.map((r) => r.id), scope }) },
  ],
  action: { id: 'call', label: 'Call', cell: (p) => (p.status === 'absent' ? <button type="button">Call</button> : null) },
  rowTap: 'quick',
}

/** The address as the router would hold it: undefined keys dropped. */
export const address: { search: Record<string, unknown> } = { search: {} }

export function narrow(rows: readonly Pupil[], q: string | undefined, status: string | undefined, grade: string | undefined): Pupil[] {
  return rows.filter(
    (p) => (!q || p.name.toLowerCase().includes(q.toLowerCase())) && (!status || p.status === status) && (!grade || p.grade === grade),
  )
}

export function Pupils({
  initial = {},
  sheet = pupilSheet,
  total,
  onOpen,
  ...rest
}: { initial?: Record<string, unknown>; sheet?: TableSheet<Pupil>; total?: number; onOpen?: (p: Pupil | undefined) => void } & Partial<
  Omit<DataTableProps<Pupil>, 'sheet' | 'rows' | 'url' | 'selection' | 'onOpen'>
>) {
  const [search, setSearch] = useState<Record<string, unknown>>(initial)
  address.search = search
  const navigate = useCallback((next: ListSearch) => {
    setSearch((prev) => {
      const merged: Record<string, unknown> = { ...prev, ...next }
      for (const k of Object.keys(merged)) if (merged[k] === undefined) delete merged[k]
      address.search = merged
      return merged
    })
  }, [])
  const url = useTableUrlState(search, navigate, sheet)
  const rows = narrow(PUPILS, url.query.q, url.preset, url.filter('grade'))
  const selection = useListSelection({ pageIds: rows.map((r) => r.id), total, resetKey: JSON.stringify(url.query.filters) + (url.query.q ?? '') })
  const [openId, setOpenId] = useState<string>()
  return (
    <DataTable
      sheet={sheet}
      rows={rows}
      url={url}
      total={total ?? PUPILS.length}
      selection={selection}
      openId={openId}
      onOpen={(p) => {
        setOpenId(p?.id)
        onOpen?.(p)
      }}
      searchDebounceMs={0}
      {...rest}
    />
  )
}
