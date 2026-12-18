import { beforeAll, describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { LegacyDataTable } from '../DataTable'
import { MobileCardRow } from '../../hig/MobileCardRow'
import { ListToolbar } from '../../hig/ListToolbar'
import { cardRow, cardSlots, fieldColumns, listSpecProblems, visibleFields, LIST_PAGE_SIZES, LIST_DEFAULT_PAGE_SIZE, type FieldSpec, type ListSpec } from '../list-spec'

interface Student {
  id: string
  name: string
  roll: number
  classrooms: number
  guardian: string
  family: string
  rate: number
  status: string
}

// The P-2 Students columns: Student, Classrooms, Guardian, Family, Attendance, Status.
// Tablet drops Classrooms and Family (3); Quick look also drops Attendance (2).
const fields: FieldSpec<Student>[] = [
  { id: 'student', label: 'Student', value: (s) => s.name, text: (s) => s.name, card: 'title', priority: 1, column: { width: 240, sortKey: 'name' } },
  { id: 'classrooms', label: 'Classrooms', value: (s) => `${s.classrooms} classroom`, card: 'none', priority: 3 },
  { id: 'guardian', label: 'Guardian', value: (s) => s.guardian, card: 'meta', priority: 1 },
  { id: 'family', label: 'Family', value: (s) => s.family, card: 'none', priority: 3 },
  { id: 'attendance', label: 'Attendance', value: (s) => `${s.rate}%`, card: 'none', priority: 2, column: { align: 'end', sortKey: 'rate', sortValue: (s) => s.rate } },
  { id: 'status', label: 'Status', value: (s) => <span data-testid="pill">{s.status}</span>, card: 'trailing', priority: 1 },
]

const spec: ListSpec<Student> = {
  id: 'academics.students',
  fields,
  rowId: (s) => s.id,
  rowHref: (s) => `/academics/students/${s.id}`,
  quickLook: { width: 384 },
  empty: { title: 'No students yet' },
}

const rows: Student[] = [
  { id: 's1', name: 'Manisha Sherpa', roll: 1, classrooms: 1, guardian: 'Rajendra Sherpa', family: '1 sibling', rate: 90, status: 'Active' },
  { id: 's2', name: 'Kshitiz Pandey', roll: 2, classrooms: 1, guardian: 'Usha Pandey', family: '2 siblings', rate: 97, status: 'Active' },
]

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

const ids = (list: readonly { id?: string }[]) => list.map((c) => c.id)

describe('ListSpec page sizes', () => {
  it('pages at 25 by default and offers 25 / 50 / 100', () => {
    expect(LIST_DEFAULT_PAGE_SIZE).toBe(25)
    expect([...LIST_PAGE_SIZES]).toEqual([25, 50, 100])
  })
})

describe('visibleFields', () => {
  it('shows every column on desktop, drops priority 3 on tablet and keeps priority 1 beside Quick look', () => {
    expect(ids(visibleFields(fields, { layout: 'desktop' }))).toEqual(['student', 'classrooms', 'guardian', 'family', 'attendance', 'status'])
    expect(ids(visibleFields(fields, { layout: 'tablet' }))).toEqual(['student', 'guardian', 'attendance', 'status'])
    expect(ids(visibleFields(fields, { layout: 'desktop', quickLook: true }))).toEqual(['student', 'guardian', 'status'])
    expect(ids(visibleFields(fields, { layout: 'tablet', quickLook: true }))).toEqual(['student', 'guardian', 'status'])
  })

  it('shows only the card slots on the phone', () => {
    expect(ids(visibleFields(fields, { layout: 'phone' }))).toEqual(['student', 'guardian', 'status'])
  })
})

describe('fieldColumns', () => {
  it('maps label, width, alignment and sorting onto DataTable columns', () => {
    const cols = fieldColumns(fields, { layout: 'desktop' })
    expect(ids(cols)).toEqual(['student', 'classrooms', 'guardian', 'family', 'attendance', 'status'])
    const student = cols[0]!
    expect(student.header).toBe('Student')
    expect(student.size).toBe(240)
    expect(student.enableSorting).toBe(true)
    const attendance = cols.find((c) => c.id === 'attendance')!
    expect(attendance.meta).toMatchObject({ align: 'right' })
    expect(attendance.enableSorting).toBe(true)
    const guardian = cols.find((c) => c.id === 'guardian')!
    expect(guardian.enableSorting).toBe(false)
    expect(guardian.meta).toMatchObject({ align: 'left' })
    expect('size' in guardian).toBe(false)
  })

  it('renders the shared formatter in a DataTable, with the sort arrow on a sortable head', () => {
    render(<LegacyDataTable columns={fieldColumns(fields, { layout: 'tablet' })} data={rows} getRowId={spec.rowId} enableSorting />)
    const table = screen.getByRole('grid')
    const heads = within(table).getAllByRole('columnheader').map((th) => th.textContent)
    expect(heads).toEqual(['Student', 'Guardian', 'Attendance', 'Status'])
    expect(within(table).getByText('Rajendra Sherpa')).toBeTruthy()
    expect(within(table).getByText('97%')).toBeTruthy()
    expect(within(table).getAllByTestId('pill')).toHaveLength(2)
    const sortStudent = within(table).getByRole('button', { name: 'Student' })
    fireEvent.click(sortStudent)
    expect(within(table).getAllByRole('columnheader')[0]!.getAttribute('aria-sort')).toBe('ascending')
    const names = within(table).getAllByRole('row').slice(1).map((r) => r.querySelector('td')?.textContent)
    expect(names).toEqual(['Kshitiz Pandey', 'Manisha Sherpa'])
  })
})

describe('cardSlots', () => {
  it('fills the MobileCardRow title, meta and trailing from the same fields', () => {
    const slots = cardSlots(fields, rows[0]!)
    expect(slots.title).toBe('Manisha Sherpa')
    expect(slots.meta).toBe('Rajendra Sherpa')
    render(<ul><MobileCardRow {...cardRow(spec, rows[0]!)} /></ul>)
    const link = screen.getByRole('link')
    expect(link.getAttribute('href')).toBe('/academics/students/s1')
    expect(link.textContent).toContain('Manisha Sherpa')
    expect(link.textContent).toContain('Rajendra Sherpa')
    expect(screen.getByTestId('pill').textContent).toBe('Active')
  })

  it('leaves out a slot no field fills', () => {
    const slots = cardSlots(fields.filter((f) => f.card !== 'meta'), rows[0]!)
    expect('meta' in slots).toBe(false)
    expect('trailing' in slots).toBe(true)
  })
})

describe('listSpecProblems', () => {
  it('passes a sound spec', () => {
    expect(listSpecProblems(spec)).toEqual([])
  })

  it('names every problem in plain words', () => {
    const bad: FieldSpec<Student>[] = [
      { id: 'a', label: 'A', value: (s) => s.name, card: 'meta', priority: 2, column: { sortKey: 'x' } },
      { id: 'a', label: 'B', value: (s) => s.name, text: (s) => s.name, card: 'meta', priority: 3, column: { sortKey: 'x' } },
    ]
    expect(listSpecProblems({ id: 'bad', fields: bad })).toEqual([
      'bad: "a" sorts by "x" but has no text or sortValue',
      'bad: two fields are called "a"',
      'bad: two fields sort by "x"',
      "bad: 2 fields fill the card's meta; a card slot takes one",
      "bad: no field is the card's title",
      'bad: no field stays beside Quick look (priority 1)',
    ])
  })
})

describe('ListToolbar desktop layout', () => {
  const chips = [{ id: 'check:low', label: 'Below 90%' }]

  it('puts search, filter controls and end controls on one line, chips below', () => {
    const onRemove = vi.fn()
    render(
      <ListToolbar
        layout="desktop"
        listName="students"
        search=""
        onSearch={vi.fn()}
        chips={chips}
        onRemoveChip={onRemove}
        controls={<button type="button">Status Active</button>}
        end={<button type="button">Export</button>}
      />,
    )
    const bar = screen.getByRole('search').closest('[data-layout="desktop"]')!
    expect(bar).toBeTruthy()
    expect(screen.getByRole('searchbox', { name: 'Search students' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Status Active' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Export' })).toBeTruthy()
    // No sheet button when the pills hold the filters.
    expect(screen.queryByRole('button', { name: /^Filters/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter Below 90%' }))
    expect(onRemove).toHaveBeenCalledWith('check:low')
  })

  it('labels the filter button and counts the filters on', () => {
    const onOpen = vi.fn()
    render(<ListToolbar layout="desktop" listName="students" search="" onSearch={vi.fn()} chips={chips} onRemoveChip={vi.fn()} onOpenFilters={onOpen} />)
    const button = screen.getByRole('button', { name: 'Filters, 1 on' })
    expect(button.getAttribute('data-filters-on')).toBe('true')
    expect(button.textContent).toContain('Filters')
    fireEvent.click(button)
    expect(onOpen).toHaveBeenCalled()
  })

  it('keeps the phone layout by default', () => {
    render(<ListToolbar listName="students" search="" onSearch={vi.fn()} chips={[]} onRemoveChip={vi.fn()} onOpenFilters={vi.fn()} />)
    expect(document.querySelector('[data-layout="desktop"]')).toBeNull()
    expect(screen.getByRole('button', { name: 'Filters' })).toBeTruthy()
  })
})
