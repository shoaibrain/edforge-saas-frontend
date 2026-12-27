import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { termWeeks, yearMonth, type SchoolDates } from '../../engine'
import { TermGrid, YearGrid } from '..'

const dates: SchoolDates = {
  start: '2027-01-01',
  end: '2027-03-31',
  weekStart: 0,
  weekend: [0, 6],
  closures: [
    { title: 'Winter break', start: '2027-01-01', end: '2027-01-08', common: true },
    { title: 'Presidents’ Day', start: '2027-02-15' },
  ],
  exams: [{ title: 'Winter term exams', start: '2027-02-12', end: '2027-02-17' }],
}
const today = '2027-02-10'
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const weekday = (iso: string) => WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()]!

function Year({ onOpen = () => {}, day = today }: { onOpen?: (id: string) => void; day?: string }) {
  const months = ([[1, 'January', 31], [2, 'February', 28]] as const).map(([m, name, count]) => ({
    id: `2027-0${m}`,
    name,
    year: '2027',
    ...yearMonth(Array.from({ length: count }, (_, i) => ({ date: `2027-0${m}-${String(i + 1).padStart(2, '0')}`, number: String(i + 1) })), dates, day),
  }))
  return <YearGrid months={months} weekdays={['S', 'M', 'T', 'W', 'T', 'F', 'S']} hrefFor={(id) => `?month=${id}`} onOpen={onOpen} />
}

function Term({ onOpen = () => {}, day = today }: { onOpen?: (start: string) => void; day?: string }) {
  const term = termWeeks(dates, { name: 'Winter term', start: '2027-01-01', end: '2027-02-19', today: day, formatWeekday: weekday })
  return (
    <TermGrid
      term={term}
      name="Winter term"
      today={day}
      weekdays={WEEKDAYS.slice(1, 6).map((name) => ({ name, letter: name[0]! }))}
      formatNumber={(iso) => String(Number(iso.slice(8)))}
      formatDate={(iso) => iso.slice(5)}
      hrefFor={(start) => `?day=${start}`}
      onOpen={onOpen}
    />
  )
}

describe('YearGrid', () => {
  it('opens a month from its card, and says which one is now', () => {
    const onOpen = vi.fn()
    render(<Year onOpen={onOpen} />)
    const february = screen.getByRole('link', { name: 'February 2027' })
    expect(february).toHaveAttribute('aria-current', 'date')
    expect(screen.getByRole('link', { name: 'January 2027' })).not.toHaveAttribute('aria-current')
    fireEvent.click(february)
    expect(onOpen).toHaveBeenCalledExactlyOnceWith('2027-02')
  })

  it('draws the exam rule under its days and says in words what the marks show', () => {
    const { container } = render(<Year />)
    const ruled = [...container.querySelectorAll('[data-exam]')].map((rule) => rule.parentElement!.getAttribute('data-day'))
    expect(ruled).toEqual(['2027-02-12', '2027-02-16', '2027-02-17'])
    expect(container.querySelector('[data-month="2027-02"]')).toHaveTextContent(/Winter term exams 12.to.17 · Presidents’ Day 15/)
    expect(screen.getByText('No school')).toBeInTheDocument()
  })

  it('starts the first day under its own weekday', () => {
    const { container } = render(<Year />)
    expect(container.querySelector<HTMLElement>('[data-day="2027-01-01"]')!.style.gridColumnStart).toBe('6')
  })
})

describe('TermGrid', () => {
  it('counts the weeks and the days, and marks this week', () => {
    render(<Term />)
    expect(screen.getByText('Week 5 of 6 · 22 of 29 school days done, 6 left after today')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Winter term by week' })).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /^Week 5 02-08/ })).toHaveAttribute('aria-current', 'date')
    expect(screen.getAllByRole('row', { name: /^Break/ })).toHaveLength(2)
  })

  it('opens the week from its row', () => {
    const onOpen = vi.fn()
    render(<Term onOpen={onOpen} />)
    const row = screen.getByRole('row', { name: /^Week 6/ })
    expect(row).toHaveAttribute('href', '?day=2027-02-15')
    fireEvent.click(row, { metaKey: true })
    expect(onOpen).not.toHaveBeenCalled()
    fireEvent.click(row)
    expect(onOpen).toHaveBeenCalledExactlyOnceWith('2027-02-15')
  })

  it('says each mark in words to a screen reader', () => {
    render(<Term />)
    const row = screen.getByRole('row', { name: /^Week 6/ })
    expect(within(row).getAllByRole('cell').slice(0, 5).map((cell) => cell.textContent)).toEqual(['15, No school', '16, Exams', '17, Exams', '18', '19'])
    expect(screen.getByRole('cell', { name: '10, Today' })).toBeInTheDocument()
  })

  it('leaves the count out when today is outside the term', () => {
    render(<Term day="2027-05-01" />)
    expect(screen.queryByText(/school days done/)).toBeNull()
    expect(screen.getAllByRole('row').every((row) => !row.hasAttribute('aria-current'))).toBe(true)
  })

  it('marks each exam day, says it in words, and keeps today a filled circle', () => {
    const { container } = render(<Term day="2027-02-16" />)
    const ruled = [...container.querySelectorAll('[data-day]')].filter((day) => day.textContent!.includes('Exams'))
    expect(ruled.map((day) => day.getAttribute('data-day'))).toEqual(['2027-02-12', '2027-02-16', '2027-02-17'])
    expect(ruled[1]).toHaveTextContent('16, Exams, Today')
    expect(ruled.map((day) => day.className.includes('area-academics-mark'))).toEqual([true, false, true])
  })
})
