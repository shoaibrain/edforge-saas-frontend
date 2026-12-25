import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { bsToGregorian, getBsMonthDays, getBsMonthName, gregorianToBs } from '@aibrains/shared-types'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      typeof o?.defaultValue === 'string' ? o.defaultValue.replace(/{{(\w+)}}/g, (_, n: string) => String(o[n] ?? '')) : k,
    i18n: { language: 'en' },
  }),
}))

import { BsDatePicker } from '../BsDatePicker'

afterEach(cleanup)

const today = '2026-11-13'
const bs = gregorianToBs(today)
const name = (m: number) => getBsMonthName(m, 'en')
const day = (d: number) => screen.getByRole('button', { name: `${d} ${name(bs.month)} ${bs.year}` }) as HTMLButtonElement

describe('BsDatePicker on CalendarGrid', () => {
  it('picks a day and emits the Gregorian date', () => {
    const onChange = vi.fn()
    render(<BsDatePicker onChange={onChange} today={today} />)
    fireEvent.click(day(5))
    expect(onChange).toHaveBeenCalledWith(bsToGregorian(bs.year, bs.month, 5))
  })

  it('marks today as the current date and the value as pressed', () => {
    render(<BsDatePicker onChange={vi.fn()} today={today} value={bsToGregorian(bs.year, bs.month, 7)} />)
    expect(day(bs.day).getAttribute('aria-current')).toBe('date')
    expect(day(7).getAttribute('aria-pressed')).toBe('true')
    expect(day(8).getAttribute('aria-pressed')).toBe('false')
  })

  it('uses 44 px cells and dims the other months\' days, which cannot be picked', () => {
    const onChange = vi.fn()
    render(<BsDatePicker onChange={onChange} today={today} />)
    expect(day(1).className).toContain('min-h-11')
    const filler = document.querySelectorAll('button[disabled]')
    filler.forEach((b) => fireEvent.click(b))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('roves focus with arrows and Home / End', () => {
    render(<BsDatePicker onChange={vi.fn()} today={today} />)
    act(() => day(bs.day).focus())
    fireEvent.keyDown(day(bs.day), { key: 'ArrowRight' })
    expect(document.activeElement).toBe(day(bs.day + 1))
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(day(bs.day))
  })

  it('Page Down and Page Up move a month and keep focus in the grid', () => {
    render(<BsDatePicker onChange={vi.fn()} today={today} />)
    act(() => day(bs.day).focus())
    fireEvent.keyDown(day(bs.day), { key: 'PageDown' })
    const next = bs.month === 12 ? 1 : bs.month + 1
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toContain(name(next))
    expect(document.activeElement?.tagName).toBe('BUTTON')
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
    fireEvent.keyDown(document.activeElement as Element, { key: 'PageUp' })
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toContain(name(bs.month))
  })

  it('Home and End reach the first row\'s ends even when other months\' days fill it (#1209)', () => {
    render(<BsDatePicker onChange={vi.fn()} today={today} />)
    const weekday = new Date(`${bsToGregorian(bs.year, bs.month, 1)}T00:00:00Z`).getUTCDay()
    act(() => day(1).focus())
    fireEvent.keyDown(day(1), { key: 'End' })
    expect(document.activeElement).toBe(day(7 - weekday))
    fireEvent.keyDown(document.activeElement as Element, { key: 'Home' })
    expect(document.activeElement).toBe(day(1))
  })

  it('ArrowLeft on the 1st turns to the previous month\'s last day, which becomes the tab stop (#1209)', () => {
    render(<BsDatePicker onChange={vi.fn()} today={today} />)
    act(() => day(1).focus())
    fireEvent.keyDown(day(1), { key: 'ArrowLeft' })
    const prev = bs.month === 1 ? { year: bs.year - 1, month: 12 } : { year: bs.year, month: bs.month - 1 }
    const last = screen.getByRole('button', { name: `${getBsMonthDays(prev.year, prev.month)} ${name(prev.month)} ${prev.year}` })
    expect(document.activeElement).toBe(last)
    expect((last as HTMLButtonElement).tabIndex).toBe(0)
    fireEvent.keyDown(last, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(day(1))
  })

  it('has no hand-rolled month grid left', () => {
    const src = readFileSync(resolve(__dirname, '../BsDatePicker.tsx'), 'utf8')
    expect(src).toContain('CalendarGrid')
    expect(src).not.toContain('aspect-square')
    expect(src).not.toContain('handleDayClick')
  })
})
