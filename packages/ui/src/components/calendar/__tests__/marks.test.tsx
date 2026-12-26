/**
 * Calendar marks (SET-A5): the priority that turns a date's classification
 * into one mark, the MiniMonth that draws it and says it, and the shared key.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { i18n, initI18n } from '@edforge/i18n'
import { axeViolations } from '../../../__tests__/axe'
import { CalendarKey, MiniMonth, markOf, type CalendarDayInput } from '..'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
})

describe('markOf', () => {
  it('gives a holiday inside an exam week the holiday mark', () => {
    expect(markOf({ eventType: 'holiday', isHoliday: true, isInstructionalDay: false, blockDescriptor: 'exam_block' })).toEqual({
      mark: 'holiday',
      dot: false,
      closed: true,
    })
  })

  it('gives a vacation block the vacation mark, over the holiday flag', () => {
    expect(markOf({ eventType: 'break', blockDescriptor: 'school_vacation', isHoliday: true }).mark).toBe('vacation')
    expect(markOf({ blockDescriptor: 'school_vacation' }).mark).toBe('vacation')
  })

  it('gives a short day with a school event the short mark and a dot', () => {
    expect(markOf({ eventType: 'early_release', events: ['school_program'], isInstructionalDay: true })).toEqual({
      mark: 'short',
      dot: true,
      closed: false,
    })
  })

  it('maps the rest of the server kinds', () => {
    const cases: [CalendarDayInput, string | null][] = [
      [{ eventType: 'exam_window' }, 'exam'],
      [{ blockDescriptor: 'exam_block', eventType: 'instructional_day' }, 'exam'],
      [{ eventType: 'monthly_test' }, 'test'],
      [{ eventType: 'in_service' }, 'staff'],
      [{ eventType: 'student_holiday', isInstructionalDay: false }, 'staff'],
      [{ blockDescriptor: 'religious_festival' }, 'holiday'],
      [{ eventType: 'non_instructional_day' }, 'holiday'],
      [{ eventType: 'late_start' }, 'short'],
      [{ isWeekend: true, isInstructionalDay: false }, 'off'],
      [{ eventType: 'holiday', isWeekend: true }, 'holiday'],
      [{ eventType: 'instructional_day', isInstructionalDay: true }, null],
      [{ eventType: 'school_program', isInstructionalDay: true }, null],
    ]
    for (const [day, mark] of cases) expect(markOf(day).mark, JSON.stringify(day)).toBe(mark)
    expect(markOf({ eventType: 'graduation' }).dot).toBe(true)
  })
})

const DAYS: Record<string, CalendarDayInput> = {
  '2026-11-20': { eventType: 'holiday', isHoliday: true, blockDescriptor: 'exam_block', name: 'Founders day' },
  '2026-12-01': { eventType: 'break', blockDescriptor: 'school_vacation', name: 'Winter vacation' },
  '2026-12-04': { eventType: 'early_release', events: ['school_program'], eventName: 'Sports day' },
  '2026-12-11': { eventType: 'holiday', isHoliday: true, isInstructionalDay: false, name: 'Harvest festival' },
  '2026-12-07': { eventType: 'exam_window' },
}

const dayButton = (iso: string) => document.querySelector<HTMLButtonElement>(`[data-day="${iso}"]`)!
const number = (iso: string) => dayButton(iso).querySelector<HTMLElement>('[data-bs-day]')!

describe('MiniMonth marks', () => {
  it('says each mark in the day’s accessible name', () => {
    render(<MiniMonth year={2083} month={8} today="2026-12-08" days={DAYS} />)
    expect(dayButton('2026-12-11')).toHaveAccessibleName(/25 Mangsir 2083.*, Holiday, school closed: Harvest festival$/)
    expect(dayButton('2026-11-20')).toHaveAccessibleName(/Holiday, school closed: Founders day$/)
    expect(dayButton('2026-12-01')).toHaveAccessibleName(/Vacation, school closed: Winter vacation$/)
    expect(dayButton('2026-12-04')).toHaveAccessibleName(/Short day, School event: Sports day$/)
    expect(dayButton('2026-12-07')).toHaveAccessibleName(/Exam day$/)
  })

  it('draws one mark per day, the event dot and the today ring', () => {
    render(<MiniMonth year={2083} month={8} today="2026-12-08" days={DAYS} />)
    expect(number('2026-11-20').className).toContain('--cal-holiday-bg')
    expect(number('2026-11-20').className).not.toContain('--cal-exam-bg')
    expect(number('2026-12-01').className).toContain('--cal-vacation-bg')
    expect(number('2026-12-04').className).toContain('--cal-short')
    expect(number('2026-12-04').querySelector('[data-mark="dot"]')).not.toBeNull()
    expect(number('2026-12-07').className).toContain('--cal-exam-bg')
    const today = dayButton('2026-12-08')
    expect(today).toHaveAttribute('aria-current', 'date')
    expect(number('2026-12-08').className).toContain('bg-[rgb(var(--cal-today))]')
    expect(number('2026-12-08').className).toContain('0_0_0_3.5px')
  })

  it('has no navigation without onMonthChange, and no axe violations', async () => {
    const { container } = render(<MiniMonth year={2083} month={8} today="2026-12-08" days={DAYS} />)
    expect(screen.queryByRole('button', { name: 'Next month' })).toBeNull()
    expect(await axeViolations(container)).toEqual([])
  })

  it('says the marks in Nepali', async () => {
    await i18n.changeLanguage('ne')
    render(<MiniMonth year={2083} month={8} today="2026-12-08" days={DAYS} />)
    expect(dayButton('2026-12-11')).toHaveAccessibleName(/बिदा, विद्यालय बन्द: Harvest festival$/)
  })
})

describe('CalendarKey', () => {
  it('lists every mark with a 10 px swatch in 11 px words', async () => {
    const { container } = render(<CalendarKey />)
    const key = screen.getByRole('list', { name: 'Calendar key' })
    expect(key.className).toContain('text-[0.6875rem]')
    expect(key.className).toContain('--text-tertiary')
    const items = within(key).getAllByRole('listitem').map((li) => li.textContent)
    expect(items).toEqual(['Today', 'Exam day', 'Monthly test', 'Holiday', 'Vacation', 'Staff only', 'Short day', 'School event', 'SWeekly off'])
    expect(key.querySelector('[data-swatch="holiday"]')!.className).toContain('h-2.5 w-2.5')
    expect(await axeViolations(container)).toEqual([])
  })

  it('shows only the marks a calendar uses', () => {
    render(<CalendarKey items={['holiday', 'vacation']} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })
})
