/// <reference types="@testing-library/jest-dom/vitest" />
import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { DayRoutine, type DayRoutineDay } from '../DayRoutine'
import { expectAccessible } from './a11y-check'

const days: DayRoutineDay[] = [
  {
    key: '2026-12-20',
    weekday: 'Sunday',
    date: '5 Poush · 20 December',
    short: 'Sun',
    day: '5',
    foot: 'Poush',
    items: [
      { key: 'e6', title: 'English · Grade 6', lines: ['10:00 AM', 'Full marks 100'] },
      { key: 'e7', title: 'English · Grade 7', lines: ['10:00 AM'] },
    ],
  },
  {
    key: '2026-12-21',
    weekday: 'Monday',
    date: '6 Poush · 21 December',
    short: 'Mon',
    day: '6',
    foot: '1 open',
    footTone: 'warning',
    items: [{ key: 'n6', title: 'Nepali · Grade 6', lines: ['10:00 AM'], outlined: true, action: <button type="button">Choose</button> }],
  },
]

describe('DayRoutine', () => {
  it('lays the days out as columns, each headed by its weekday and date', async () => {
    const { container } = render(<DayRoutine days={days} layout="columns" stripLabel="Exam days" />)
    const sunday = screen.getByRole('region', { name: 'Sunday, 5 Poush · 20 December' })
    expect(within(sunday).getByRole('heading', { name: 'Sunday' })).toBeInTheDocument()
    expect(within(sunday).getAllByRole('listitem')).toHaveLength(2)
    expect(container.querySelector('[data-routine-item="n6"]')).toHaveAttribute('data-outlined')
    expect(container.querySelector('[data-routine-item="e6"]')).not.toHaveAttribute('data-outlined')
    expect(screen.getByRole('button', { name: 'Choose' })).toBeInTheDocument()
    await expectAccessible(container)
  })

  it('on a phone is a strip of days; choosing one shows its items', async () => {
    const { container } = render(<DayRoutine days={days} layout="strip" stripLabel="Exam days" />)
    const strip = screen.getByRole('group', { name: 'Exam days' })
    const [sun, mon] = within(strip).getAllByRole('button')
    expect(sun).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('English · Grade 6')).toBeInTheDocument()
    fireEvent.click(mon!)
    expect(mon).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('English · Grade 6')).not.toBeInTheDocument()
    expect(screen.getByText('Nepali · Grade 6')).toBeInTheDocument()
    await expectAccessible(container)
  })
})
