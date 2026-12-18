import { afterEach, describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import type { ColumnDef } from '@tanstack/react-table'
import { LegacyDataTable } from '../DataTable'
import { createActionsColumn, createSelectColumn } from '../column-helpers'
import { RowLink, ROW_LINK_CONTROL, ROW_LINK_ROW } from '../RowLink'
import { searchHref } from '../row-href'
import { MobileCardRow } from '../../hig/MobileCardRow'

interface Invoice {
  id: string
  number: string
  student: string
}

const data: Invoice[] = [
  { id: 'inv-1', number: 'INV-0001', student: 'Manisha Sherpa' },
  { id: 'inv-2', number: 'INV-0002', student: 'Kshitiz Pandey' },
]

const columns: ColumnDef<Invoice, unknown>[] = [
  createSelectColumn<Invoice>(),
  { id: 'number', header: 'Invoice', cell: ({ row }) => row.original.number },
  { id: 'student', header: 'Student', cell: ({ row }) => row.original.student },
  createActionsColumn<Invoice>({ cell: () => <button type="button">More</button> }),
]

afterEach(() => window.history.replaceState(null, '', '/'))

describe('DataTable rowHref (S6-05)', () => {
  it('makes each row an anchor with the record href, not a button row', () => {
    render(<LegacyDataTable columns={columns} data={data} getRowId={(r) => r.id} rowHref={(r) => `/finance/invoices/${r.id}`} onRowClick={vi.fn()} enableRowSelection />)
    const links = screen.getAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/finance/invoices/inv-1', '/finance/invoices/inv-2'])
    expect(links[0]!.textContent).toBe('INV-0001')
    expect(links[0]!.getAttribute('data-row-id')).toBe('inv-1')
    const row = links[0]!.closest('tr')!
    expect(row.getAttribute('role')).toBeNull()
    expect(row.getAttribute('tabindex')).toBeNull()
    expect(row.className).toContain(ROW_LINK_ROW)
    // The link sits in the first data cell; the checkbox and the menu stay above its overlay.
    expect(screen.queryByRole('button', { name: /INV-0001/ })).toBeNull()
    const cells = within(row).getAllByRole('cell')
    expect(cells[0]!.className).toContain(ROW_LINK_CONTROL)
    expect(cells[1]!.contains(links[0]!)).toBe(true)
    expect(cells[2]!.className).not.toContain(ROW_LINK_CONTROL)
    expect(cells[3]!.className).toContain(ROW_LINK_CONTROL)
  })

  it('a plain click stays in the app; a new-tab click is left to the browser', () => {
    const open = vi.fn()
    render(<LegacyDataTable columns={columns} data={data} rowHref={(r) => `/finance/invoices/${r.id}`} onRowClick={open} />)
    const link = screen.getAllByRole('link')[1]!
    const plain = fireEvent.click(link)
    expect(plain).toBe(false) // default prevented
    expect(open).toHaveBeenCalledWith(data[1])
    open.mockClear()
    expect(fireEvent.click(link, { ctrlKey: true })).toBe(true)
    expect(fireEvent.click(link, { metaKey: true })).toBe(true)
    expect(fireEvent.click(link, { shiftKey: true })).toBe(true)
    expect(open).not.toHaveBeenCalled()
  })

  it('checking a row does not follow its link', () => {
    const open = vi.fn()
    render(<LegacyDataTable columns={columns} data={data} getRowId={(r) => r.id} rowHref={(r) => `/finance/invoices/${r.id}`} onRowClick={open} enableRowSelection />)
    const boxes = screen.getAllByRole('checkbox')
    fireEvent.click(boxes[1]!)
    expect(open).not.toHaveBeenCalled()
  })

  it('without rowHref the row keeps its button behaviour', () => {
    const open = vi.fn()
    render(<LegacyDataTable columns={columns.slice(1, 3)} data={data} onRowClick={open} />)
    expect(screen.queryByRole('link')).toBeNull()
    const rows = screen.getAllByRole('button')
    fireEvent.keyDown(rows[0]!, { key: 'Enter' })
    expect(open).toHaveBeenCalledWith(data[0])
  })
})

describe('RowLink', () => {
  it('follows the href itself when no onOpen is given', () => {
    render(<RowLink href="/academics/exams?sel=mid">Mid-term</RowLink>)
    const link = screen.getByRole('link', { name: 'Mid-term' })
    expect(fireEvent.click(link)).toBe(true)
    expect(link.hasAttribute('data-row-link')).toBe(true)
  })
})

describe('searchHref', () => {
  it('sets or removes a key on this page and keeps the rest', () => {
    window.history.replaceState(null, '', '/finance/invoices?status=open&sel=inv-1#top')
    expect(searchHref({ sel: 'inv-2' })).toBe('/finance/invoices?status=open&sel=inv-2')
    expect(searchHref({ sel: undefined })).toBe('/finance/invoices?status=open')
    expect(searchHref({ sel: '', status: undefined })).toBe('/finance/invoices')
  })
})

describe('MobileCardRow', () => {
  it('is a real link to the record on the phone', () => {
    const push = vi.fn()
    render(<ul><MobileCardRow title="Manisha Sherpa" meta="Grade 1 · Roll 1" href="/academics/students/s1" onPress={push} /></ul>)
    const link = screen.getByRole('link')
    expect(link.getAttribute('href')).toBe('/academics/students/s1')
    expect(fireEvent.click(link)).toBe(false)
    expect(push).toHaveBeenCalledTimes(1)
    expect(fireEvent.click(link, { metaKey: true })).toBe(true)
    expect(push).toHaveBeenCalledTimes(1)
  })
})
