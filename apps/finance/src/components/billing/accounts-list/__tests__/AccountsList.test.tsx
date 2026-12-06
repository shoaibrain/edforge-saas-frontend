/**
 * Student accounts rows are real links (S6-05, L-5): each row links to this
 * page with `?sel=`, so a new tab or a copied link lands on the same quick
 * look; a plain click opens it in the app, and the row has no click handler.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { StudentAccount } from '@edforge/types'
import { AccountsList } from '../AccountsList'
import { accountRow } from '../accounts-view'

const acc = (id: string, name: string, balance: number) =>
  ({ id: `acc-${id}`, studentId: id, schoolId: 's', studentName: name, gradeLevel: '3', balance, totalPaid: 0, createdAt: '', updatedAt: '' }) as StudentAccount

const rows = [accountRow(acc('st-1', 'Manisha Sherpa', 9000)), accountRow(acc('st-2', 'Kshitiz Pandey', 500))]

afterEach(() => window.history.replaceState(null, '', '/'))

function renderList(onOpen = vi.fn(), selectedId?: string) {
  render(<AccountsList rows={rows} calendar="ad" lang="en" money={(n) => `NPR ${n}`} gradeLabel={(g) => `Grade ${g}`} onOpen={onOpen} selectedId={selectedId} emptyText="None" />)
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
