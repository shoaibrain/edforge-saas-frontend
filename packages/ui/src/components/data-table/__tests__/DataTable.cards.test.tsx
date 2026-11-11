/**
 * Phone card layout (P4). Below 640px DataTable renders rows as stacked
 * cards; desktop keeps the <table>. Load-bearing behaviors:
 * - role resolution: explicit meta.card wins; defaults pick title / status
 *   badge / right-aligned value / fields; select/expand/actions are chrome
 * - every visible cell renders exactly once (no duplicated text)
 * - "Select all rows" + per-card "Select row" checkboxes; actions clicks
 *   don't trigger the card's onRowClick; Enter opens a card
 * - the Sort menu drives the table's sorting
 * - cardLayout="off" keeps the table on phones
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../DataTable'
import { createActionsColumn, createSelectColumn } from '../column-helpers'
import { resolveCardRoles } from '../card-roles'

function installMatchMedia(width: number) {
  window.matchMedia = vi.fn((query: string) => {
    const min = query.match(/min-width:\s*(\d+)px/)
    return {
      matches: min ? width >= Number(min[1]) : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }
  }) as unknown as typeof window.matchMedia
}

interface Invoice {
  id: string
  number: string
  student: string
  amount: string
  status: string
  due: string
}

const DATA: Invoice[] = [
  { id: 'a', number: 'INV-001', student: 'Aarav Sharma', amount: 'NPR 1,200', status: 'Paid', due: '2026-07-01' },
  { id: 'b', number: 'INV-002', student: 'Bhavna Poudel', amount: 'NPR 3,400', status: 'Overdue', due: '2026-06-01' },
]

function columns(onAction = vi.fn()): ColumnDef<Invoice>[] {
  return [
    createSelectColumn<Invoice>(),
    { id: 'number', accessorKey: 'number', header: 'Invoice' },
    { id: 'student', accessorKey: 'student', header: 'Student', meta: { card: 'subtitle' } },
    { id: 'amount', accessorKey: 'amount', header: 'Amount', meta: { align: 'right' } },
    { id: 'due', accessorKey: 'due', header: 'Due date' },
    { id: 'status', accessorKey: 'status', header: 'Status' },
    createActionsColumn<Invoice>({
      cell: ({ row }) => (
        <button type="button" onClick={() => onAction(row.original.id)}>
          Open {row.original.number}
        </button>
      ),
    }),
  ]
}

describe('resolveCardRoles', () => {
  it('applies defaults and lets explicit meta.card win', () => {
    const col = (id: string, meta?: object) =>
      ({ id, columnDef: { header: id, meta } }) as never
    const roles = resolveCardRoles([
      col('select'),
      col('number'),
      col('student', { card: 'subtitle' }),
      col('amount', { align: 'right' }),
      col('due'),
      col('status'),
      col('actions'),
      col('notes', { card: 'hidden' }),
    ])
    expect(Object.fromEntries(roles)).toEqual({
      select: 'select',
      number: 'title',
      student: 'subtitle',
      amount: 'value',
      due: 'field',
      status: 'badge',
      actions: 'actions',
      notes: 'hidden',
    })
  })

  it('an explicit title elsewhere stops the first-column default', () => {
    const col = (id: string, meta?: object) =>
      ({ id, columnDef: { header: id, meta } }) as never
    const roles = resolveCardRoles([col('code'), col('name', { card: 'title' })])
    expect(roles.get('code')).toBe('field')
    expect(roles.get('name')).toBe('title')
  })
})

describe('DataTable — phone card layout', () => {
  beforeEach(() => installMatchMedia(375))

  it('renders cards (no table) with each cell exactly once', () => {
    render(<DataTable columns={columns()} data={DATA} enableRowSelection />)
    expect(document.querySelector('table')).toBeNull()
    const list = screen.getByRole('list', { name: 'Results' })
    const cards = within(list).getAllByRole('listitem')
    expect(cards).toHaveLength(2)
    // Single-match queries prove no duplicated cell output.
    expect(screen.getAllByText('INV-001')).toHaveLength(1)
    expect(screen.getAllByText('NPR 3,400')).toHaveLength(1)
    // Fields carry their column label.
    expect(within(cards[0]).getByText('Due date')).toBeTruthy()
    expect(within(cards[0]).getByText('2026-07-01')).toBeTruthy()
  })

  it('select all + per-card select work; actions do not trigger the card click', () => {
    const onRowClick = vi.fn()
    const onAction = vi.fn()
    render(
      <DataTable
        columns={columns(onAction)}
        data={DATA}
        enableRowSelection
        onRowClick={onRowClick}
      />,
    )
    const rowBoxes = screen.getAllByRole('checkbox', { name: 'Select row' })
    expect(rowBoxes).toHaveLength(2)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all rows' }))
    expect(rowBoxes.every((b) => (b as HTMLInputElement).checked)).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Open INV-002' }))
    expect(onAction).toHaveBeenCalledWith('b')
    expect(onRowClick).not.toHaveBeenCalled()
  })

  it('cards open on click and Enter', () => {
    const onRowClick = vi.fn()
    render(<DataTable columns={columns()} data={DATA} onRowClick={onRowClick} />)
    const card = screen.getByText('INV-001').closest('[data-card]') as HTMLElement
    fireEvent.click(card)
    fireEvent.keyDown(card, { key: 'Enter' })
    expect(onRowClick).toHaveBeenCalledTimes(2)
    expect(onRowClick).toHaveBeenCalledWith(DATA[0])
  })

  it('the Sort menu sorts the cards', async () => {
    const user = userEvent.setup()
    render(<DataTable columns={columns()} data={DATA} enableSorting />)
    const order = () =>
      within(screen.getByRole('list', { name: 'Results' }))
        .getAllByRole('listitem')
        .map((li) => (li.textContent?.includes('INV-001') ? 'a' : 'b'))
    expect(order()).toEqual(['a', 'b'])

    await user.click(screen.getByRole('button', { name: /Sort/ }))
    await user.click(screen.getByRole('menuitem', { name: 'Invoice Descending' }))
    expect(order()).toEqual(['b', 'a'])
  })

  it('trims the pagination footer to Showing + Prev/Next', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ ...DATA[0], id: `r${i}`, number: `INV-${100 + i}` }))
    render(<DataTable columns={columns()} data={many} pagination={{ pageSize: 10 }} />)
    expect(screen.getByText('Next')).toBeTruthy()
    expect(screen.getByText('Prev')).toBeTruthy()
    expect(document.querySelector('select')).toBeNull()
    expect(screen.queryByRole('button', { name: '2' })).toBeNull()
  })

  it('ignores maxHeight so cards flow with the page scroll', () => {
    const { container } = render(<DataTable columns={columns()} data={DATA} maxHeight="400px" />)
    expect((container.firstElementChild as HTMLElement).style.maxHeight).toBe('')
  })

  it('cardLayout="off" keeps the table on phones', () => {
    render(<DataTable columns={columns()} data={DATA} cardLayout="off" />)
    expect(screen.getByRole('grid')).toBeTruthy()
    expect(screen.queryByRole('list', { name: 'Results' })).toBeNull()
  })
})

describe('DataTable — desktop', () => {
  it('renders the table at ≥640px', () => {
    installMatchMedia(1280)
    render(<DataTable columns={columns()} data={DATA} />)
    expect(screen.getByRole('grid')).toBeTruthy()
    expect(document.querySelector('[data-card-list]')).toBeNull()
  })
})
