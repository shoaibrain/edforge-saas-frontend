/**
 * Student accounts rows are real links (S6-05, L-5): each row links to this
 * page with `?sel=`, so a new tab or a copied link lands on the same quick
 * look; a plain click opens it in the app, and the row has no click handler.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { cardSlots } from '@edforge/ui'
import type { StudentAccount } from '@edforge/types'
import { AccountsList } from '../AccountsList'
import { accountRow } from '../accounts-view'
import { accountColumns, accountsListSpec } from '../accounts-list-spec'

const acc = (id: string, name: string, balance: number) =>
  ({ id: `acc-${id}`, studentId: id, schoolId: 's', studentName: name, gradeLevel: '3', balance, totalPaid: 0, createdAt: '', updatedAt: '' }) as StudentAccount

const rows = [accountRow(acc('st-1', 'Manisha Sherpa', 9000)), accountRow(acc('st-2', 'Kshitiz Pandey', 500))]

afterEach(() => window.history.replaceState(null, '', '/'))

function renderList(onOpen = vi.fn(), selectedId?: string) {
  const spec = accountsListSpec({ t: (key) => key, money: (n) => `NPR ${n}`, calendar: 'ad', lang: 'en', gradeLabel: (g) => `Grade ${g}`, onOpen, phoneLine: () => null, phoneBalance: () => null, empty: 'None' })
  render(<AccountsList rows={rows} fields={accountColumns(spec, false)} selectedId={selectedId} emptyText="None" />)
  return onOpen
}

describe('AccountsList rows', () => {
  it('is an anchor with the quick look href for each student', () => {
    window.history.replaceState(null, '', '/finance/accounts?chip=late')
    renderList()
    const links = screen.getAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/finance/accounts?chip=late&sel=st-1', '/finance/accounts?chip=late&sel=st-2'])
    expect(links[0]).toHaveTextContent('Manisha Sherpa')
    expect(links[0]).toHaveAttribute('data-row-id', 'st-1')
    const row = links[0]!.closest('tr')!
    expect(row).not.toHaveAttribute('tabindex')
    expect(row).not.toHaveAttribute('role')
  })

  it('a plain click opens the quick look in the app; a new-tab click is left to the browser', () => {
    const onOpen = renderList()
    const link = screen.getByRole('link', { name: 'Kshitiz Pandey' })
    expect(fireEvent.click(link)).toBe(false)
    expect(onOpen).toHaveBeenCalledWith(rows[1])
    onOpen.mockClear()
    expect(fireEvent.click(link, { metaKey: true })).toBe(true)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('marks the open row', () => {
    renderList(vi.fn(), 'st-2')
    expect(screen.getByRole('link', { name: 'Kshitiz Pandey' }).closest('tr')).toHaveAttribute('aria-selected', 'true')
  })
})

describe('Student accounts on the list board (S8-05)', () => {
  const spec = accountsListSpec({
    t: (key) => key,
    money: (n) => `NPR ${n}`,
    calendar: 'ad',
    lang: 'en',
    gradeLabel: (g) => `Grade ${g}`,
    onOpen: vi.fn(),
    phoneLine: (r) => `Grade ${r.grade}`,
    phoneBalance: (r) => `NPR ${r.owed}`,
    empty: 'None',
  })

  it("the table's columns are the ListSpec's; Quick look drops Last payment; Owed shows the list's order", () => {
    const { unmount } = render(<AccountsList rows={rows} fields={accountColumns(spec, false)} emptyText="None" />)
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['accountsList.table.child', 'accountsList.table.owed', 'accountsList.table.late', 'accountsList.table.last'])
    expect(screen.getByRole('columnheader', { name: 'accountsList.table.owed' })).toHaveAttribute('aria-sort', 'descending')
    unmount()
    render(<AccountsList rows={rows} fields={accountColumns(spec, true)} emptyText="None" />)
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['accountsList.table.child', 'accountsList.table.owed', 'accountsList.table.late'])
  })

  it('the phone card is the child, the line and the balance, linking to the account', () => {
    const slots = cardSlots(spec.fields, rows[0]!)
    expect(slots.title).toBe('Manisha Sherpa')
    expect(slots.meta).toBe('Grade 3')
    expect(slots.trailing).toBe('NPR 9000')
    expect(spec.rowHref(rows[0]!)).toBe('/finance/accounts/st-1')
  })
})
