import { describe, it, expect, vi, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { bsToGregorian, getBsMonthName, gregorianToBs } from '@aibrains/shared-types'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}))

import { BsDatePicker, DateInput } from '../BsDatePicker'

afterEach(cleanup)

const today = '2026-11-13'
const bsToday = gregorianToBs(today)
const dayButton = (day: number) =>
  screen.getByRole('button', { name: `${day} ${getBsMonthName(bsToday.month, 'en')} ${bsToday.year}` }) as HTMLButtonElement

describe('BsDatePicker', () => {
  it("opens on the given today's month when there is no value", () => {
    render(<BsDatePicker onChange={vi.fn()} today={today} />)
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe(
      `Bikram Sambat calendar: ${getBsMonthName(bsToday.month, 'en')} ${bsToday.year}`,
    )
  })

  it('days after maxDate cannot be picked; maxDate itself can', () => {
    const onChange = vi.fn()
    render(<BsDatePicker onChange={onChange} today={today} maxDate={today} />)

    expect(dayButton(bsToday.day).disabled).toBe(false)
    const tomorrow = dayButton(bsToday.day + 1)
    expect(tomorrow.disabled).toBe(true)
    fireEvent.click(tomorrow)
    expect(onChange).not.toHaveBeenCalled()

    fireEvent.click(dayButton(bsToday.day))
    expect(onChange).toHaveBeenCalledWith(bsToGregorian(bsToday.year, bsToday.month, bsToday.day))
  })
})

describe('DateInput on Bikram Sambat', () => {
  it('shows the picked day first, then the month and year', () => {
    render(<DateInput value="2026-11-24" onChange={vi.fn()} calendarSystem="bikram_sambat" label="From" />)
    expect(screen.getByText('9 Mangsir 2083')).toBeTruthy()
  })

  it('names a compact field with the day-first date', () => {
    render(<DateInput value="2026-11-24" onChange={vi.fn()} calendarSystem="bikram_sambat" label="From" compact />)
    expect(screen.getByRole('button', { name: 'From: 9 Mangsir 2083' })).toBeTruthy()
  })
})
