import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { Pager, pagerSlots } from '../Pager'

const labels = {
  range: (from: number, to: number, total: number) => `${from}–${to} of ${total}`,
  rowsPerPage: 'Rows per page',
  previous: 'Previous page',
  next: 'Next page',
  page: (n: number) => `Page ${n}`,
  nav: 'Pages',
}

describe('pagerSlots', () => {
  it('lists every page up to seven', () => {
    expect(pagerSlots(3, 5)).toEqual([1, 2, 3, 4, 5])
  })
  it('keeps the first, the last and the pages around the current one', () => {
    expect(pagerSlots(1, 11)).toEqual([1, 2, null, 11])
    expect(pagerSlots(6, 11)).toEqual([1, null, 5, 6, 7, null, 11])
    expect(pagerSlots(11, 11)).toEqual([1, null, 10, 11])
  })
})

describe('Pager', () => {
  it('shows the range, marks the current page and moves between pages', () => {
    const onPage = vi.fn()
    render(<Pager page={1} pages={11} from={1} to={50} total={515} size={50} onPage={onPage} onSize={vi.fn()} labels={labels} />)
    expect(screen.getByText('1–50 of 515')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Page 1' }).getAttribute('aria-current')).toBe('page')
    expect((screen.getByRole('button', { name: 'Previous page' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    fireEvent.click(screen.getByRole('button', { name: 'Page 11' }))
    expect(onPage.mock.calls).toEqual([[2], [11]])
  })

  it('changes rows per page and hides the pages when there is only one', () => {
    const onSize = vi.fn()
    render(<Pager page={1} pages={1} from={1} to={30} total={30} size={50} onPage={vi.fn()} onSize={onSize} labels={labels} />)
    expect(screen.queryByRole('navigation')).toBeNull()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '25' } })
    expect(onSize).toHaveBeenCalledWith(25)
  })
})
