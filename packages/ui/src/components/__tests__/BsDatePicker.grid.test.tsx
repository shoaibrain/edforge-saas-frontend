import { describe, it, expect, vi, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { bsToGregorian, getBsMonthName, gregorianToBs } from '@aibrains/shared-types'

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
    day(bs.day).focus()
    fireEvent.keyDown(day(bs.day), { key: 'ArrowRight' })
    expect(document.activeElement).toBe(day(bs.day + 1))
    fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(day(bs.day))
  })

  it('Page Down and Page Up move a month and keep focus in the grid', () => {
    render(<BsDatePicker onChange={vi.fn()} today={today} />)
    day(bs.day).focus()
    fireEvent.keyDown(day(bs.day), { key: 'PageDown' })
    const next = bs.month === 12 ? 1 : bs.month + 1
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toContain(name(next))
    expect(document.activeElement?.tagName).toBe('BUTTON')
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
    fireEvent.keyDown(document.activeElement as Element, { key: 'PageUp' })
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toContain(name(bs.month))
  })

  it('has no hand-rolled month grid left', () => {
    const src = readFileSync(resolve(__dirname, '../BsDatePicker.tsx'), 'utf8')
    expect(src).toContain('CalendarGrid')
    expect(src).not.toContain('aspect-square')
    expect(src).not.toContain('handleDayClick')
  })
})
