import { afterEach, beforeAll, describe, it, expect, vi } from 'vitest'
import { cleanup, render, screen, fireEvent } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'
import { resetViewport, setPhone } from '../../../../../../test-utils/phone'
import { CursorPager, Pager, pagerSlots } from '../Pager'
import { devicePage } from '../pager-model'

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

describe('Pager defaults (S6-06)', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  afterEach(async () => {
    cleanup()
    resetViewport()
    await i18n.changeLanguage('en')
  })

  it('reads its words from common.pager: "26–50 of 186", rows per page 25 / 50 / 100', () => {
    const onSize = vi.fn()
    render(<Pager page={2} pages={8} from={26} to={50} total={186} size={25} onPage={vi.fn()} onSize={onSize} />)
    expect(screen.getByText('26–50 of 186')).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'Pages' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Page 2' }).getAttribute('aria-current')).toBe('page')
    const select = screen.getByRole('combobox', { name: 'Rows per page' }) as HTMLSelectElement
    expect([...select.options].map((o) => o.value)).toEqual(['25', '50', '100'])
    fireEvent.change(select, { target: { value: '100' } })
    expect(onSize).toHaveBeenCalledWith(100)
  })

  it('says it in Nepali under ne', async () => {
    await i18n.changeLanguage('ne')
    render(<Pager page={1} pages={8} from={1} to={25} total={186} size={25} onPage={vi.fn()} onSize={vi.fn()} />)
    expect(screen.getByText('186 मध्ये 1–25')).toBeTruthy()
    expect(screen.getByRole('combobox', { name: 'प्रति पाना पङ्क्ति' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'अर्को पाना' })).toBeTruthy()
  })

  it('keeps "25 of 186 · Show 25 more" on the phone and shows the next rows under the ones there', () => {
    setPhone()
    const onPage = vi.fn()
    render(<Pager variant="auto" page={1} pages={8} from={1} to={25} total={186} size={25} onPage={onPage} onSize={vi.fn()} />)
    expect(screen.getByText('25 of 186')).toBeTruthy()
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.queryByRole('navigation')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show 25 more' }))
    expect(onPage).toHaveBeenCalledWith(2)
  })

  it('counts only what is left, and stops at the end', () => {
    const { rerender } = render(<Pager variant="more" page={7} pages={8} from={1} to={175} total={186} size={25} onPage={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Show 11 more' })).toBeTruthy()
    rerender(<Pager variant="more" page={8} pages={8} from={1} to={186} total={186} size={25} onPage={vi.fn()} />)
    expect(screen.getByText('186 of 186')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('keeps numbered pages on tablet and desktop with variant auto', () => {
    render(<Pager variant="auto" page={1} pages={8} from={1} to={25} total={186} size={25} onPage={vi.fn()} />)
    expect(screen.getByRole('navigation', { name: 'Pages' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /more/ })).toBeNull()
  })
})

describe('devicePage', () => {
  const rows = Array.from({ length: 186 }, (_, i) => i + 1)

  it('pages the loaded rows 25 at a time', () => {
    const p = devicePage(rows, { page: 2, size: 25 })
    expect(p).toMatchObject({ page: 2, pages: 8, from: 26, to: 50, total: 186 })
    expect(p.rows).toHaveLength(25)
    expect(p.rows[0]).toBe(26)
  })

  it('keeps the page within the pages there are', () => {
    expect(devicePage(rows, { page: 99, size: 25 })).toMatchObject({ page: 8, from: 176, to: 186 })
    expect(devicePage(rows, { page: 0, size: 100 })).toMatchObject({ page: 1, pages: 2, to: 100 })
    expect(devicePage([], { page: 3, size: 25 })).toMatchObject({ page: 1, pages: 1, from: 0, to: 0, total: 0, rows: [] })
  })

  it('on the phone shows every row up to the page', () => {
    const p = devicePage(rows, { page: 2, size: 25, more: true })
    expect(p).toMatchObject({ from: 1, to: 50 })
    expect(p.rows).toHaveLength(50)
  })
})

describe('CursorPager (S6-06)', () => {
  afterEach(() => resetViewport())

  it('offers 25 / 50 / 100 rows a read on tablet and desktop', () => {
    const onSize = vi.fn()
    const onNext = vi.fn()
    render(<CursorPager hasPrev={false} hasNext onPrev={vi.fn()} onNext={onNext} size={25} onSize={onSize} />)
    fireEvent.change(screen.getByRole('combobox', { name: 'Rows per page' }), { target: { value: '50' } })
    expect(onSize).toHaveBeenCalledWith(50)
    fireEvent.click(screen.getByRole('button', { name: /Next page/ }))
    expect(onNext).toHaveBeenCalled()
    expect((screen.getByRole('button', { name: /Previous page/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('is one "Show 25 more" on the phone, with the server total when it gives one', () => {
    setPhone()
    const onNext = vi.fn()
    const { rerender } = render(<CursorPager variant="auto" hasPrev={false} hasNext onPrev={vi.fn()} onNext={onNext} size={25} shown={25} total={186} />)
    expect(screen.getByText('25 of 186')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Show 25 more' }))
    expect(onNext).toHaveBeenCalled()
    rerender(<CursorPager variant="auto" hasPrev={false} hasNext onPrev={vi.fn()} onNext={onNext} size={25} shown={50} loading />)
    expect(screen.queryByText(/ of /)).toBeNull()
    const more = screen.getByRole('button', { name: 'Show 25 more' }) as HTMLButtonElement
    expect(more.disabled).toBe(true)
    expect(more.getAttribute('aria-busy')).toBe('true')
    rerender(<CursorPager variant="auto" hasPrev={false} hasNext={false} onPrev={vi.fn()} onNext={onNext} size={25} shown={50} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('shows nothing when there is one page and no size choice', () => {
    const { container } = render(<CursorPager hasPrev={false} hasNext={false} onPrev={vi.fn()} onNext={vi.fn()} />)
    expect(container.innerHTML).toBe('')
  })
})
