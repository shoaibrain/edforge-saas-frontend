import { describe, it, expect, beforeEach } from 'vitest'
import { render, fireEvent, act } from '@testing-library/react'
import { LegacyDataTable } from '../DataTable'
import type { ColumnDef } from '@tanstack/react-table'

interface Row {
  id: string
  name: string
}

const columns: ColumnDef<Row, unknown>[] = [{ accessorKey: 'name', header: 'Name' }]
const DATA: Row[] = Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, name: i === 7 ? 'Yogesh Rai' : `Student ${i}` }))

const nextFrame = () => act(() => new Promise<void>((r) => requestAnimationFrame(() => r())))
const stored = (id: string) => JSON.parse(localStorage.getItem(`dt:${id}`) ?? 'null')
const bodyRows = (c: HTMLElement) => c.querySelectorAll('tbody tr').length

function Server({ tableId }: { tableId: string }) {
  return (
    <LegacyDataTable<Row>
      columns={columns}
      data={DATA}
      getRowId={(r) => r.id}
      tableId={tableId}
      enableSorting
      pagination={{ pageSize: 10 }}
      pageSizes={[10, 20, 50]}
      searchPlaceholder="Search"
      serverPagination={{ hasMore: true, isFetching: false, onLoadMore: () => {} }}
    />
  )
}

function Client({ tableId }: { tableId: string }) {
  return (
    <LegacyDataTable<Row>
      columns={columns}
      data={DATA}
      getRowId={(r) => r.id}
      tableId={tableId}
      pagination={{ pageSize: 10 }}
      searchPlaceholder="Search"
    />
  )
}

describe('LegacyDataTable search persistence', () => {
  beforeEach(() => localStorage.clear())

  it('a server-paginated table neither saves nor restores its search', async () => {
    const first = render(<Server tableId="finance.accounts" />)
    fireEvent.change(first.getByPlaceholderText('Search'), { target: { value: 'Yogesh' } })
    await nextFrame()
    expect(stored('finance.accounts')).not.toHaveProperty('globalFilter')
    first.unmount()

    const again = render(<Server tableId="finance.accounts" />)
    expect((again.getByPlaceholderText('Search') as HTMLInputElement).value).toBe('')
    expect(bodyRows(again.container)).toBe(10)
  })

  it('migration: a search saved earlier is cleared on load; sorting, density, visibility and page size stay', async () => {
    localStorage.setItem(
      'dt:finance.payments',
      JSON.stringify({
        v: 1,
        globalFilter: 'Yogesh',
        pageSize: 20,
        density: 'compact',
        sorting: [{ id: 'name', desc: true }],
        columnVisibility: { name: true },
      }),
    )
    const { container, getByPlaceholderText } = render(<Server tableId="finance.payments" />)
    expect((getByPlaceholderText('Search') as HTMLInputElement).value).toBe('')
    expect(bodyRows(container)).toBe(20)
    const now = stored('finance.payments')
    expect(now).not.toHaveProperty('globalFilter')
    expect(now).toMatchObject({ v: 1, pageSize: 20, density: 'compact', sorting: [{ id: 'name', desc: true }], columnVisibility: { name: true } })
    await nextFrame()
    expect(stored('finance.payments')).not.toHaveProperty('globalFilter')
    expect(stored('finance.payments')).toMatchObject({ pageSize: 20, density: 'compact', sorting: [{ id: 'name', desc: true }] })
  })

  it('a client-paginated table still restores its search', async () => {
    const first = render(<Client tableId="settings.local" />)
    fireEvent.change(first.getByPlaceholderText('Search'), { target: { value: 'Yogesh' } })
    await nextFrame()
    first.unmount()
    const again = render(<Client tableId="settings.local" />)
    expect((again.getByPlaceholderText('Search') as HTMLInputElement).value).toBe('Yogesh')
    expect(bodyRows(again.container)).toBe(1)
  })
})
