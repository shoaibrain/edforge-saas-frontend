import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { testT } from './test-t'

vi.mock('@edforge/i18n', async () => {
  const { testT: t } = await import('./test-t')
  return { useTranslation: () => ({ t }) }
})

import { YearStrip } from '../YearStrip'
import type { CalendarMark, CalendarTerm } from '../types'

const TODAY = '2026-11-28' // 13 Mangsir 2083
const START = '2026-04-14' // 1 Baishakh 2083
const END = '2027-04-13' // 30 Chaitra 2083
const BS_MONTHS = ['Baishakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra']

const terms: CalendarTerm[] = [
  { id: 't1', name: 'Term 1', start: '2026-04-20', end: '2026-11-30', color: 'teal', exams: [{ start: '2026-11-23', end: '2026-11-27', name: 'Midterm' }] },
  { id: 't2', name: 'Term 2', start: '2026-12-03', end: '2027-03-30', color: 'blue' },
]
const marks: CalendarMark[] = [
  { id: 'h1', kind: 'holiday', name: 'Founders Day', start: '2026-11-28' },
  { id: 'h2', kind: 'holiday', name: 'Tihar', start: '2026-11-08', end: '2026-11-11' },
  { id: 'e1', kind: 'event', name: 'Sports Week', start: '2026-12-01', end: '2026-12-02' },
]

function renderStrip(props: Partial<Parameters<typeof YearStrip>[0]> = {}) {
  return render(
    <YearStrip start={START} end={END} calendar="bikram_sambat" terms={terms} marks={marks} today={TODAY} language="en" {...props} />,
  )
}

const strip = () => screen.getByTestId('year-strip')
const monthButtons = () => within(strip()).getAllByRole('button')
const monthItem = (key: string) => strip().querySelector(`[data-month="${key}"]`) as HTMLElement

describe('YearStrip', () => {
  it('draws one button per BS month, in order, with its name', () => {
    renderStrip()
    expect(monthButtons()).toHaveLength(12)
    expect(monthButtons().map((b) => b.getAttribute('aria-label')!.split(' · ')[0])).toEqual(BS_MONTHS.map((m) => `${m} 2083`))
    expect(within(monthItem('2083-08')).getByText('Mangsir')).toBeInTheDocument()
  })

  it('draws Gregorian months for a Gregorian school', () => {
    renderStrip({ calendar: 'gregorian', start: '2026-08-15', end: '2027-06-10' })
    expect(monthButtons()).toHaveLength(11)
    expect(monthButtons()[0].getAttribute('aria-label')).toMatch(/^August 2026 · /)
  })

  it('scrolls sideways with snapping on narrow screens and fits the width from 720px', () => {
    renderStrip()
    expect(strip()).toHaveClass('flex', 'overflow-x-auto', 'snap-x', 'snap-mandatory', 'min-[720px]:snap-none')
    within(strip())
      .getAllByRole('listitem')
      .forEach((item) => expect(item).toHaveClass('snap-start', 'shrink-0', 'min-[720px]:flex-1'))
  })

  it('reads out terms, exams, holidays, events and today for each month', () => {
    renderStrip()
    expect(within(monthItem('2083-08')).getByRole('button')).toHaveAttribute(
      'aria-label',
      [
        'Mangsir 2083',
        testT('calendar.today'),
        'Term 1, Term 2',
        testT('calendar.year.exams', { names: 'Midterm' }),
        testT('calendar.year.holidays', { count: 1, n: '1' }),
        testT('calendar.year.events', { count: 1, n: '1' }),
      ].join(' · '),
    )
    expect(within(monthItem('2083-07')).getByRole('button').getAttribute('aria-label')).toContain(
      testT('calendar.year.holidays', { count: 1, n: '1' }),
    )
    expect(within(monthItem('2083-12')).getByRole('button').getAttribute('aria-label')).toBe(
      ['Chaitra 2083', 'Term 2'].join(' · '),
    )
    // Baishakh 2083 starts before Term 1: still in a term for part of it.
    expect(within(monthItem('2083-01')).getByRole('button').getAttribute('aria-label')).toBe('Baishakh 2083 · Term 1')
  })

  it('says when a month has no term', () => {
    renderStrip({ terms: [terms[0]] })
    expect(within(monthItem('2083-12')).getByRole('button').getAttribute('aria-label')).toBe(
      ['Chaitra 2083', testT('calendar.year.noTerm')].join(' · '),
    )
  })

  it('draws a band per term in that term\'s crayon and shows today in words', () => {
    renderStrip()
    const bands = within(monthItem('2083-08')).getByTestId('term-bands').children
    expect(bands).toHaveLength(2)
    expect(bands[0].className).toContain('bg-[rgb(var(--crayon-teal))]')
    expect(bands[1].className).toContain('bg-[rgb(var(--crayon-blue))]')
    expect(within(monthItem('2083-08')).getByText(testT('calendar.today'))).toBeInTheDocument()
    expect(within(monthItem('2083-08')).getByRole('button')).toHaveAttribute('aria-current', 'date')
    expect(within(monthItem('2083-09')).queryByText(testT('calendar.today'))).toBeNull()
  })

  it('pairs with a month view through selectedMonth and onSelectMonth', async () => {
    const user = userEvent.setup()
    const onSelectMonth = vi.fn()
    renderStrip({ selectedMonth: '2083-08', onSelectMonth })
    expect(within(monthItem('2083-08')).getByRole('button')).toHaveAttribute('aria-pressed', 'true')
    expect(within(monthItem('2083-09')).getByRole('button')).toHaveAttribute('aria-pressed', 'false')
    await user.click(within(monthItem('2083-09')).getByRole('button'))
    expect(onSelectMonth).toHaveBeenCalledWith('2083-09')
  })

  it('takes a custom label and keys its colours in words', () => {
    renderStrip({ label: 'Year 2083' })
    expect(screen.getByRole('list', { name: 'Year 2083' })).toBe(strip())
    const legend = screen.getByRole('list', { name: testT('calendar.legend.label') })
    expect(within(legend).getByText('Term 1')).toBeInTheDocument()
    expect(within(legend).getByText(testT('calendar.legend.holiday'))).toBeInTheDocument()
  })

  it('uses Nepali month names and Devanagari digits in Nepali', () => {
    renderStrip({ language: 'ne' })
    const mangsir = within(monthItem('2083-08')).getByRole('button')
    expect(mangsir.getAttribute('aria-label')).toMatch(/^मंसिर २०८३ · /)
    expect(mangsir.getAttribute('aria-label')).toContain(testT('calendar.year.holidays', { count: 1, n: '१' }))
    expect(within(monthItem('2083-01')).getByText('२०८३')).toBeInTheDocument()
    expect(mangsir.textContent).not.toMatch(/\d/)
  })
})
