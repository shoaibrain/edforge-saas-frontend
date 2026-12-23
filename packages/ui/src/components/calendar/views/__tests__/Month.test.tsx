import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { createKindRegistry, monthDays, type CalendarItem, type SchoolDates } from '../../engine'
import { MonthGrid, PhoneMonth } from '..'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const dates: SchoolDates = {
  start: '2026-08-24',
  end: '2027-06-10',
  weekStart: 0,
  weekend: [0, 6],
  closures: [
    { title: 'Presidents’ Day', start: '2027-02-15' },
    { title: 'Staff learning day', start: '2027-02-19', common: true },
  ],
  exams: [{ title: 'Winter term exams', start: '2027-02-12', end: '2027-02-18' }],
}
const kinds = createKindRegistry()
const items: CalendarItem[] = [
  { id: 'briefing', kind: 'meeting', title: 'Morning briefing', start: '2027-02-10', startMinute: 470 },
  { id: 'presidents', kind: 'holiday', title: 'Presidents’ Day', start: '2027-02-15' },
  { id: 'away', kind: 'leave', title: 'Ryan Doyle, training', start: '2027-02-10', end: '2027-02-12' },
  { id: 'debate', kind: 'academic', title: 'Grade 10 debate', start: '2027-02-16', startMinute: 600 },
]
const built = (lead?: string) =>
  monthDays(
    Array.from({ length: 28 }, (_, i) => {
      const date = new Date(Date.UTC(2027, 0, 31 + i)).toISOString().slice(0, 10)
      return { date, number: String(Number(date.slice(8))) }
    }),
    items,
    { dates, kinds, today: '2027-02-10', lead },
  ).map((day, i) => ({ ...day, label: `February ${day.number}`, name: WEEKDAYS[i % 7]!, day: `February ${day.number}` }))

function Month({ onSelect, lead }: { onSelect?: (date: string) => void; lead?: string }) {
  const weekdays = WEEKDAYS.map((name, i) => ({ name, short: name.slice(0, 3), weekend: i === 0 || i === 6 }))
  return <MonthGrid label="February 2027" days={built(lead)} weekdays={weekdays} kinds={kinds} lead={lead} selected="2027-02-16" onSelect={onSelect} look={<p>The day</p>} />
}

describe('MonthGrid', () => {
  it('says why school is shut, on the day', () => {
    render(<Month onSelect={() => {}} />)
    expect(screen.getByRole('button', { name: 'February 15, No school, Presidents’ Day, 1 item' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'February 19, Staff learning day, no school, 0 items' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'February 16, winter term exams, 1 item' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('counts leave with the rest, as the day’s quick look does', () => {
    render(<Month onSelect={() => {}} />)
    expect(screen.getByRole('button', { name: 'February 10, 2 items' })).toBeInTheDocument()
  })

  it('opens a day from anywhere in its cell and shows its quick look', () => {
    const onSelect = vi.fn()
    render(<Month onSelect={onSelect} />)
    fireEvent.click(screen.getByText('Morning briefing'))
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('2027-02-10')
    expect(screen.getByText('The day')).toBeInTheDocument()
  })

  it('moves over the weekend with the arrow keys', () => {
    render(<Month onSelect={() => {}} />)
    const day = (n: number) => screen.getByRole('button', { name: new RegExp(`^February ${n},`) })
    day(12).focus()
    fireEvent.keyDown(day(12), { key: 'ArrowRight' })
    expect(day(15)).toHaveFocus()
    fireEvent.keyDown(day(15), { key: 'ArrowUp' })
    expect(day(8)).toHaveFocus()
  })

  it('takes the exam rule’s words away beside a layer that leads', () => {
    const { rerender } = render(<Month />)
    expect(screen.getAllByText('Winter term exams')).toHaveLength(2)
    rerender(<Month lead="fees" />)
    expect(screen.queryByText('Winter term exams')).not.toBeInTheDocument()
  })
})

describe('PhoneMonth', () => {
  function Phone() {
    const [picked, setPicked] = useState('2027-02-10')
    return <PhoneMonth label="February 2027" days={built()} weekdays={WEEKDAYS.map((name) => ({ name, letter: name[0]! }))} picked={picked} onPick={setPicked} kinds={kinds} today="2027-02-10" formatTime={(minute) => `at ${minute}`} />
  }

  it('lists the picked day with its times', () => {
    render(<Phone />)
    const month = screen.getByRole('group', { name: 'February 2027' })
    expect(within(month).getByRole('button', { name: 'February 10, 2 items' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Morning briefing')).toBeInTheDocument()
    expect(screen.getByText(/at 470/)).toBeInTheDocument()
    fireEvent.click(within(month).getByRole('button', { name: 'February 16, winter term exams, 1 item' }))
    expect(screen.getByText('Grade 10 debate')).toBeInTheDocument()
    expect(screen.queryByText('Morning briefing')).not.toBeInTheDocument()
    expect(screen.getByText(/at 600/)).toBeInTheDocument()
    fireEvent.click(within(month).getByRole('button', { name: 'February 15, no school, 1 item' }))
    expect(screen.getByText('Presidents’ Day')).toBeInTheDocument()
  })
})
