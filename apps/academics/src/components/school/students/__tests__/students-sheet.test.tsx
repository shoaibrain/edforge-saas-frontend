/// <reference types="@testing-library/jest-dom" />
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { studentsSheet, type StudentsSheetContext } from '../students-sheet'
import type { StudentsPersona } from '../../../../lib/school/students-list'
import type { StudentRow } from '../useStudentsList'

const row: StudentRow = {
  id: 'st-1',
  student: {
    studentId: 'st-1',
    firstName: 'Ethan',
    lastName: 'Carter',
    studentNumber: 'ID 2024-0412',
    status: 'active',
    guardians: [{ isPrimary: true, relationship: 'mother', firstName: 'Sarah', lastName: 'Carter', hasPhone: true }],
    guardianName: 'Sarah Carter',
    guardianRelationship: 'mother',
    guardianPhone: '(970) 555-0110',
  } as never,
  name: 'Ethan Carter',
  grade: '8',
  section: { sectionId: 's-8B', grade: '8', letter: 'B', register: true } as never,
  attendance: { rate: 96, missed: 1 },
  review: [],
  leftThisYear: false,
  duplicateOf: null,
  joined: null,
  added: null,
  pair: null,
} as StudentRow

const ctx: StudentsSheetContext = {
  t: (key, v) => (v?.pct !== undefined ? `${v.pct}%` : key),
  formatNumber: String,
  formatDay: (d) => d,
  classOf: () => '8 B',
  classNameOf: () => 'Grade 8 B',
  wide: true,
  attendanceOn: true,
  toFix: 0,
  grades: [],
  classes: [],
  canMove: true,
  toFixView: false,
  onMove: () => undefined,
  onExport: () => undefined,
}

describe('Students sheet, Parent column (design v2 students/list)', () => {
  it.each<StudentsPersona>(['admin', 'principal', 'vice-principal', 'staff', 'counselor'])('%s sees the parent phone masked in the list, as every row of the approved list draws it', (persona) => {
    const columns = studentsSheet(persona, ctx).columns as unknown as { id: string; cell: (r: StudentRow) => React.ReactNode }[]
    const parent = columns.find((c) => c.id === 'parent')
    expect(parent).toBeDefined()
    render(<div>{parent!.cell(row)}</div>)
    expect(screen.getByText(/Sarah Carter/)).toHaveTextContent('Sarah Carter · (970) •••-0110')
    expect(screen.queryByText(/555-0110/)).not.toBeInTheDocument()
  })

  it('shows a number the server masked with only the digits it sent', () => {
    const columns = studentsSheet('teacher', ctx).columns as unknown as { id: string; cell: (r: StudentRow) => React.ReactNode }[]
    render(<div>{columns.find((c) => c.id === 'parent')!.cell({ ...row, student: { ...row.student, guardianPhone: '*******110', guardianPhoneMasked: true } as never })}</div>)
    expect(screen.getByText(/Sarah Carter/)).toHaveTextContent('Sarah Carter · •••-110')
  })

  it('names whoever the number belongs to, and no one when the row does not say', () => {
    const columns = studentsSheet('admin', ctx).columns as unknown as { id: string; cell: (r: StudentRow) => React.ReactNode }[]
    const cell = (extra: Record<string, unknown>) => render(<div data-testid="cell">{columns.find((c) => c.id === 'parent')!.cell({ ...row, student: { ...row.student, ...extra } as never })}</div>)
    const other = cell({ guardianName: 'Owen Carter' })
    expect(screen.getByTestId('cell')).toHaveTextContent('Owen Carter · (970) •••-0110')
    expect(screen.queryByText(/Sarah Carter/)).not.toBeInTheDocument()
    other.unmount()
    cell({ guardianName: undefined })
    expect(screen.getByTestId('cell').textContent).toBe('(970) •••-0110')
  })
})

describe('Students sheet, what a row says beside the name and on a phone', () => {
  const lead = (r: StudentRow) => (studentsSheet('admin', ctx).lead as unknown as { cell: (r: StudentRow) => React.ReactNode }).cell(r)

  it('says Left or Needs review ahead of the day joined', () => {
    render(<div>{lead({ ...row, joined: '2026-09-08', review: ['noGuardian' as never] })}</div>)
    expect(screen.getByText('studentsList.needsReview')).toBeInTheDocument()
    expect(screen.queryByText('studentsList.joined')).not.toBeInTheDocument()
    render(<div>{lead({ ...row, joined: '2026-11-22', student: { ...row.student, status: 'withdrawn' } })}</div>)
    expect(screen.getByText('studentsList.left')).toBeInTheDocument()
  })

  it("keeps the attendance of a pair's kept record on a phone, except beside its second record in To fix", () => {
    const kept = { ...row, pair: { key: 'p', kept: true } }
    const value = (toFixView: boolean) => (studentsSheet('admin', { ...ctx, toFixView }).phone as unknown as { value: (r: StudentRow) => React.ReactNode }).value(kept)
    render(<div>{value(false)}</div>)
    expect(screen.getByText('96%')).toBeInTheDocument()
    expect(value(true)).toBeNull()
  })
})

describe('Students sheet while brothers and sisters are not checked', () => {
  const absent = new Map([['st-1', { guardian: { name: 'Sarah Carter', phone: '(970) 555-0110' }, word: null, excused: false }]])
  type Column = { id: string; cell: (r: StudentRow) => React.ReactNode }
  const drawn = (familyMarks: 'pending' | 'failed', out?: unknown) => {
    const sheet = studentsSheet('admin', { ...ctx, ...(out ? { absent: out as never } : {}) })
    const r = { ...row, student: { ...row.student, familyMarks } as never }
    const columns = sheet.columns as unknown as Column[]
    return render(<div>{columns.map((c) => <div key={c.id}>{c.cell(r)}</div>)}</div>)
  }

  it.each(['pending', 'failed'] as const)('draws no number and no call while %s, in the list and in Absent today', (state) => {
    for (const out of [undefined, absent]) {
      const { unmount, container } = drawn(state, out)
      expect(container).not.toHaveTextContent('0110')
      expect(container.querySelector('a[href^="tel:"]')).toBeNull()
      expect(container.textContent?.includes('studentRecord.askOffice')).toBe(state === 'failed')
      unmount()
    }
  })
})

describe('Students sheet, Print ID cards', () => {
  const action = (c: Partial<StudentsSheetContext>) => (studentsSheet('admin', { ...ctx, ...c }).bulk as unknown as { id: string; disabledReason?: (rows: StudentRow[]) => string | undefined }[])

  it('sits between Move class and Export, as the design draws it', () => {
    expect(action({ onPrintCards: () => undefined }).map((a) => a.id)).toEqual(['move', 'cards', 'export'])
  })

  it('is not offered while ID cards are switched off', () => {
    expect(action({}).map((a) => a.id)).toEqual(['move', 'export'])
  })

  it('takes one class at a time, as the server prints them', () => {
    const cards = action({ onPrintCards: () => undefined })[1]
    const other = { ...row, id: 'st-2', section: { ...row.section, sectionId: 's-8A' } } as StudentRow
    expect(cards.disabledReason!([row, row])).toBeUndefined()
    expect(cards.disabledReason!([row, other])).toBe('studentsList.cards.oneClass')
    expect(cards.disabledReason!([{ ...row, section: null }])).toBe('studentsList.cards.noClass')
    expect(cards.disabledReason!(Array.from({ length: 101 }, () => row))).toBe('studentsList.cards.tooMany')
  })
})
