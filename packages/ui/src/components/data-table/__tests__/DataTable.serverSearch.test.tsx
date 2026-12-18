import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { useState } from 'react'
import { LegacyDataTable } from '../DataTable'
import type { ColumnDef } from '@tanstack/react-table'

interface Row {
  id: string
  name: string
  status: string
}

const columns: ColumnDef<Row, unknown>[] = [
  { accessorKey: 'name', header: 'Name', enableSorting: true },
  { accessorKey: 'status', header: 'Status', filterFn: 'arrIncludesSome' },
]
// What the server returned for a search: the matched name is NOT in the row
// (a payment matched by a sibling's name), so a client filter would drop it.
const DATA: Row[] = Array.from({ length: 30 }, (_, i) => ({
  id: `r${i}`,
  name: `Payment ${String(i).padStart(2, '0')}`,
  status: i % 2 ? 'refunded' : 'completed',
}))
const bodyRows = (c: HTMLElement) => c.querySelectorAll('tbody tr').length

function Server({ initialSearch = '', data = DATA, tableId = 'finance.payments' }: { initialSearch?: string; data?: Row[]; tableId?: string }) {
  const [search, setSearch] = useState(initialSearch)
  return (
    <LegacyDataTable<Row>
      columns={columns}
      data={data}
      getRowId={(r) => r.id}
      tableId={tableId}
      enableSorting
      defaultSort={[{ id: 'name', desc: true }]}
      pagination={{ pageSize: 10 }}
      searchPlaceholder="Search"
      searchValue={search}
      onSearchChange={setSearch}
      serverPagination={{ hasMore: true, isFetching: false, onLoadMore: () => {} }}
    />
  )
}

describe('LegacyDataTable with serverPagination: the server filters, the client never does', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.restoreAllMocks())

  it('shows every row the server sent, whatever the search box says', () => {
    const { container } = render(<Server initialSearch="Sunita" />)
    expect((screen.getByPlaceholderText('Search') as HTMLInputElement).value).toBe('Sunita')
    expect(bodyRows(container)).toBe(10)
    expect(screen.getByText('Showing 1-10 of 30+ results')).toBeTruthy()
  })

  it('ignores a persisted search and column filter (the hidden-filter trap)', () => {
    localStorage.setItem(
      'dt:finance.payments',
      JSON.stringify({ v: 1, globalFilter: 'Yogesh', columnFilters: [{ id: 'status', value: ['refunded'] }], pageSize: 10 }),
    )
    const { container } = render(<Server />)
    expect(bodyRows(container)).toBe(10)
    expect(screen.getByText('Showing 1-10 of 30+ results')).toBeTruthy()
    const now = JSON.parse(localStorage.getItem('dt:finance.payments') ?? '{}')
    expect(now).not.toHaveProperty('globalFilter')
    expect(now).not.toHaveProperty('columnFilters')
  })

  it('keeps the server order: no client sort, no sort indicator', () => {
    const { container } = render(<Server />)
    const first = container.querySelector('tbody tr td')?.textContent
    expect(first).toBe('Payment 00')
    expect(container.querySelector('th[aria-sort]')).toBeNull()
  })

  it('returns to the first page when the search changes', () => {
    const { container } = render(<Server />)
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('Showing 11-20 of 30+ results')).toBeTruthy()
    fireEvent.change(screen.getByPlaceholderText('Search'), { target: { value: 'Ra' } })
    expect(screen.getByText('Showing 1-10 of 30+ results')).toBeTruthy()
    expect(bodyRows(container)).toBe(10)
  })

  it('warns in development when a server table has an uncontrolled search box', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(
      <LegacyDataTable<Row>
        columns={columns}
        data={DATA}
        tableId="finance.invoices"
        pagination={{ pageSize: 10 }}
        searchPlaceholder="Search"
        serverPagination={{ hasMore: false, onLoadMore: () => {} }}
      />,
    )
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('needs controlled search'))
  })

  it('a client table still filters and sorts its rows', () => {
    const { container } = render(
      <LegacyDataTable<Row>
        columns={columns}
        data={DATA}
        enableSorting
        pagination={{ pageSize: 10 }}
        searchPlaceholder="Search"
      />,
    )
    fireEvent.change(screen.getByPlaceholderText('Search'), { target: { value: 'Payment 07' } })
    expect(bodyRows(container)).toBe(1)
    expect(container.querySelector('th[aria-sort]')).not.toBeNull()
  })
})
