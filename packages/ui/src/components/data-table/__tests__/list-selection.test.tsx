/**
 * Selection (#790 S6-08, P-2 board 7 "Rows selected"): a row's checkbox
 * selects without opening Quick look; once a row is ticked the dark
 * SelectionContextBar shows the count and the bulk actions; the header
 * checkbox selects the rows on this page only and the bar then offers
 * "Select all 272"; the phone has no bulk selection.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { useMemo } from 'react'
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setPhone } from '../../../../../../test-utils/phone'
import { LegacyDataTable } from '../DataTable'
import { createSelectColumn } from '../column-helpers'
import { fieldColumns, type FieldSpec } from '../list-spec'
import { useListSelection, useSelectionLabels, type ListSelectionScope } from '../list-selection'
import { SelectionContextBar } from '../../header-zone/SelectionContextBar'

interface Student {
  id: string
  name: string
  guardian: string
}

const page: Student[] = [
  { id: 's1', name: 'Manisha Sherpa', guardian: 'Rajendra Sherpa' },
  { id: 's2', name: 'Kshitiz Pandey', guardian: 'Usha Pandey' },
  { id: 's3', name: 'Srijana Joshi', guardian: 'Shyam Joshi' },
]

const fields: FieldSpec<Student>[] = [
  { id: 'student', label: 'Student', value: (s) => s.name, card: 'title', priority: 1 },
  { id: 'guardian', label: 'Guardian', value: (s) => s.guardian, card: 'meta', priority: 1 },
]

const message = vi.fn<(scope: ListSelectionScope) => void>()
const open = vi.fn<(id: string) => void>()

/** One page of a list the server pages: 3 rows shown of 272. */
function StudentsList({ total = 272 }: { total?: number }) {
  const selection = useListSelection({ pageIds: page.map((s) => s.id), total })
  const names = useSelectionLabels()
  const columns = useMemo(
    () => [
      createSelectColumn<Student>({ page: names.page, row: (s) => names.row(s.name) }),
      ...fieldColumns(fields, { layout: 'desktop' }),
    ],
    [names],
  )
  return (
    <>
      <LegacyDataTable
        columns={columns}
        data={page}
        getRowId={(s) => s.id}
        enableRowSelection={selection.enabled}
        rowSelection={selection.rowSelection}
        onRowSelectionChange={selection.onRowSelectionChange}
        rowHref={(s) => `/academics/students?sel=${s.id}`}
        onRowClick={(s) => open(s.id)}
      />
      {selection.count > 0 && (
        <SelectionContextBar
          variant="float"
          selectedCount={selection.count}
          totalCount={total}
          onSelectAll={selection.offerAll ? selection.selectAll : undefined}
          onClear={selection.clear}
          actions={[
            {
              id: 'message',
              label: 'Message guardians',
              applicableIds: [],
              wholeSelection: true,
              onAction: () => message(selection.scope),
            },
          ]}
        />
      )}
    </>
  )
}

const bar = () => screen.queryByRole('toolbar', { name: 'Selection actions' })

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(async () => {
  resetViewport()
  message.mockReset()
  open.mockReset()
  await initI18n().changeLanguage('en')
})

describe('list selection', () => {
  it("a row's checkbox selects it without opening Quick look, and the dark bar shows the count", () => {
    render(<StudentsList />)
    expect(bar()).toBeNull()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Manisha Sherpa' }))

    expect(open).not.toHaveBeenCalled()
    expect(screen.getByRole('checkbox', { name: 'Select Manisha Sherpa' })).toBeChecked()
    expect(screen.getAllByRole('row').find((tr) => tr.getAttribute('aria-selected') === 'true')).toHaveTextContent('Manisha Sherpa')
    const toolbar = bar()!
    expect(toolbar).toHaveAttribute('data-variant', 'float')
    expect(toolbar.className).toContain('bg-[rgb(var(--background-inverse))]')
    expect(within(toolbar).getByText('1 selected')).toBeTruthy()
    expect(within(toolbar).getByRole('button', { name: 'Message guardians' })).toBeTruthy()
    expect(within(toolbar).getByRole('button', { name: 'Clear' })).toBeTruthy()
    // One row of the page is not the whole page: no "Select all" yet.
    expect(within(toolbar).queryByRole('button', { name: /Select all/ })).toBeNull()
  })

  it('the header checkbox selects the rows on this page only, then the bar offers "Select all 272"', () => {
    render(<StudentsList />)
    const header = screen.getByRole('checkbox', { name: 'Select the rows on this page' })

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Kshitiz Pandey' }))
    expect((header as HTMLInputElement).indeterminate).toBe(true)

    fireEvent.click(header)
    expect(header).toBeChecked()
    expect(within(bar()!).getByText('3 selected')).toBeTruthy()

    fireEvent.click(within(bar()!).getByRole('button', { name: 'Message guardians' }))
    expect(message).toHaveBeenLastCalledWith({ all: false, ids: ['s2', 's1', 's3'] })

    fireEvent.click(within(bar()!).getByRole('button', { name: 'Select all 272' }))
    expect(within(bar()!).getByText('272 selected')).toBeTruthy()
    expect(within(bar()!).queryByRole('button', { name: /Select all/ })).toBeNull()
    fireEvent.click(within(bar()!).getByRole('button', { name: 'Message guardians' }))
    expect(message).toHaveBeenLastCalledWith({ all: true, except: [] })

    // Unticking a row keeps the rest of the scope selected.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Srijana Joshi' }))
    expect(within(bar()!).getByText('271 selected')).toBeTruthy()
    fireEvent.click(within(bar()!).getByRole('button', { name: 'Message guardians' }))
    expect(message).toHaveBeenLastCalledWith({ all: true, except: ['s3'] })
  })

  it('the header checkbox clears the page when the page is selected', () => {
    render(<StudentsList />)
    const header = screen.getByRole('checkbox', { name: 'Select the rows on this page' })
    fireEvent.click(header)
    fireEvent.click(header)
    expect(header).not.toBeChecked()
    expect(bar()).toBeNull()
  })

  it('Clear and Esc clear the selection and the bar goes', () => {
    render(<StudentsList />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Manisha Sherpa' }))
    fireEvent.click(within(bar()!).getByRole('button', { name: 'Clear' }))
    expect(bar()).toBeNull()
    expect(screen.getByRole('checkbox', { name: 'Select Manisha Sherpa' })).not.toBeChecked()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Kshitiz Pandey' }))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(bar()).toBeNull()
  })

  it('says it in Nepali under ne', async () => {
    await act(async () => {
      await initI18n().changeLanguage('ne')
    })
    render(<StudentsList />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'यो पानाका पङ्क्तिहरू चयन गर्नुहोस्' }))
    const toolbar = screen.getByRole('toolbar', { name: 'चयन कारबाहीहरू' })
    expect(within(toolbar).getByText('3 चयन गरियो')).toBeTruthy()
    expect(within(toolbar).getByRole('button', { name: 'सबै 272 चयन गर्नुहोस्' })).toBeTruthy()
    expect(within(toolbar).getByRole('button', { name: 'खाली गर्नुहोस्' })).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: 'Manisha Sherpa चयन गर्नुहोस्' })).toBeChecked()
  })

  it('the phone has no bulk selection', () => {
    setPhone()
    const { result } = renderHook(() => useListSelection({ pageIds: ['s1', 's2'], total: 272 }))
    expect(result.current.enabled).toBe(false)
    act(() => result.current.togglePage(true))
    act(() => result.current.toggle('s1'))
    expect(result.current.count).toBe(0)
    expect(result.current.rowSelection).toEqual({})

    render(<SelectionContextBar variant="float" selectedCount={2} onClear={() => {}} actions={[]} />)
    expect(bar()).toBeNull()
  })
})

describe('useListSelection', () => {
  it('"Select all" picks every id when the list holds them all', () => {
    const allIds = ['s1', 's2', 's3', 's4', 's5']
    const { result } = renderHook(() => useListSelection({ pageIds: ['s1', 's2'], allIds }))
    act(() => result.current.togglePage())
    expect(result.current.page).toBe('all')
    expect(result.current.offerAll).toBe(true)
    act(() => result.current.selectAll())
    expect(result.current.count).toBe(5)
    expect(result.current.offerAll).toBe(false)
    expect(result.current.scope).toEqual({ all: false, ids: allIds })
  })

  it('a new search or filter starts the selection afresh', () => {
    const { result, rerender } = renderHook(
      ({ q }: { q: string }) => useListSelection({ pageIds: ['s1', 's2'], total: 40, resetKey: q }),
      { initialProps: { q: '' } },
    )
    act(() => result.current.toggle('s1'))
    expect(result.current.count).toBe(1)
    rerender({ q: 'sujata' })
    expect(result.current.count).toBe(0)
  })

  it('does not offer "Select all" when the page is the whole list', () => {
    const { result } = renderHook(() => useListSelection({ pageIds: ['s1', 's2'], total: 2 }))
    act(() => result.current.togglePage())
    expect(result.current.count).toBe(2)
    expect(result.current.offerAll).toBe(false)
  })
})
