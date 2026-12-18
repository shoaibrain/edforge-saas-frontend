import { describe, it, expect, beforeEach } from 'vitest'
import { useCallback, useState } from 'react'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { LegacyDataTable } from '../DataTable'
import type { ColumnDef } from '@tanstack/react-table'

interface Row {
  id: string
  name: string
}
const columns: ColumnDef<Row, unknown>[] = [{ accessorKey: 'name', header: 'Name' }]

/** A cursor-paged server; `pages[i]` is what call i returns. Loads resolve on a timer, like a fetch. */
function Harness({ pages, partial }: { pages: Row[][]; partial?: boolean }) {
  const [loaded, setLoaded] = useState<{ rows: Row[]; next: number }>({ rows: [], next: 0 })
  const [fetching, setFetching] = useState(false)
  const [calls, setCalls] = useState(0)
  const load = useCallback(() => {
    setFetching(true)
    setCalls((c) => c + 1)
    setTimeout(() => {
      setLoaded((l) => ({ rows: [...l.rows, ...(pages[l.next] ?? [])], next: l.next + 1 }))
      setFetching(false)
    }, 5)
  }, [pages])
  const [started, setStarted] = useState(false)
  if (!started) {
    setStarted(true)
    load()
  }
  return (
    <>
      <span data-testid="calls">{calls}</span>
      <LegacyDataTable<Row>
        columns={columns}
        data={loaded.rows}
        getRowId={(r) => r.id}
        pagination={{ pageSize: 10 }}
        searchPlaceholder="Search"
        emptyState={{ title: 'Nothing here' }}
        serverPagination={{
          hasMore: loaded.next < pages.length,
          isFetching: fetching,
          onLoadMore: load,
          partial,
        }}
      />
    </>
  )
}

const rows = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}`, name: `${prefix} ${i}` }))
const calls = () => Number(screen.getByTestId('calls').textContent)
const settle = () => act(() => new Promise((r) => setTimeout(r, 120)))

describe('LegacyDataTable: empty server pages with hasMore', () => {
  beforeEach(() => localStorage.clear())

  it('skips up to 3 empty pages automatically and shows the rows behind them', async () => {
    render(<Harness pages={[[], [], rows('Late', 5)]} />)
    expect(await screen.findByText('Late 0')).toBeTruthy()
    expect(calls()).toBe(3)
  })

  it('a first page {items:[], hasMore:true} keeps a way forward after the automatic skips', async () => {
    render(<Harness pages={[[], [], [], [], [], rows('Far', 3)]} />)
    // The initial load plus 3 automatic skips, then it stops.
    await waitFor(() => expect(calls()).toBe(4))
    await settle()
    expect(calls()).toBe(4)
    expect(screen.getByText('Nothing here')).toBeTruthy()
    const next = screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement
    expect(next.disabled).toBe(false)

    fireEvent.click(next)
    expect(await screen.findByText('Far 0')).toBeTruthy()
    expect(calls()).toBe(6)
  })

  it('Next past the loaded rows keeps going through up to 3 empty pages', async () => {
    render(<Harness pages={[rows('A', 10), [], [], rows('B', 4)]} />)
    expect(await screen.findByText('A 0')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('B 0')).toBeTruthy()
    expect(calls()).toBe(4)
  })
})

describe('LegacyDataTable: a partial server search', () => {
  beforeEach(() => localStorage.clear())

  it('does not skip empty partial pages; Continue searching reads the next one', async () => {
    render(<Harness partial pages={[[], [], rows('Zed', 2)]} />)
    await settle()
    expect(calls()).toBe(1)
    expect(screen.getByTestId('data-table-partial-search').textContent).toMatch(/searched so far/)

    fireEvent.click(screen.getByRole('button', { name: 'Continue searching' }))
    await settle()
    expect(calls()).toBe(2)
    fireEvent.click(screen.getByRole('button', { name: 'Continue searching' }))
    expect(await screen.findByText('Zed 0')).toBeTruthy()
    expect(calls()).toBe(3)
    // The last page: no more to search, so no note and no "+".
    expect(screen.queryByTestId('data-table-partial-search')).toBeNull()
    expect(screen.getByText('Showing 1-2 of 2 results')).toBeTruthy()
  })

  it('Next on a partial search loads one page, not three', async () => {
    render(<Harness partial pages={[rows('A', 10), [], [], rows('B', 4)]} />)
    expect(await screen.findByText('A 0')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await settle()
    expect(calls()).toBe(2)
    expect(screen.getByText('Continue searching')).toBeTruthy()
  })
})
