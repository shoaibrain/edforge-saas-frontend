import { useState } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'

const periods = vi.hoisted(() => ({ result: {} as Record<string, unknown> }))
vi.mock('@/hooks/useClassPeriods', () => ({ useClassPeriods: () => periods.result }))

import { ClassPeriodPicker } from '../ClassPeriodPicker'
import { inPeriodSet } from '../period-set'

const period = (periodId: string, classPeriodName: string, startTime: string, endTime: string, sortOrder: number, extra: object = {}) => ({
  periodId,
  schoolId: 's1',
  tenantId: 't1',
  classPeriodName,
  startTime,
  endTime,
  durationMinutes: 40,
  sortOrder,
  periodType: 'instructional',
  isAcademic: true,
  createdAt: '',
  updatedAt: '',
  ...extra,
})

const ITEMS = [
  period('m2', 'Period 2', '06:40', '07:20', 2, { periodSet: 'Morning' }),
  period('m1', 'Period 1', '06:00', '06:40', 1, { periodSet: 'Morning' }),
  period('mt', 'Tiffin', '07:20', '07:50', 3, { periodSet: 'Morning ', periodType: 'lunch', isAcademic: false, durationMinutes: 30 }),
  period('d1', 'Period 1', '10:00', '10:45', 1, { durationMinutes: 45 }),
]

function Harness(props: { periodSet?: string | null; spy?: (id: string) => void; onCreate?: () => void }) {
  const [value, setValue] = useState<string | null>(null)
  return (
    <ClassPeriodPicker
      schoolId="s1"
      periodSet={props.periodSet}
      value={value}
      onChange={(id) => {
        props.spy?.(id)
        setValue(id)
      }}
      onCreate={props.onCreate}
    />
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  periods.result = { data: { items: ITEMS, hasMore: false }, isLoading: false, isError: false }
})

describe('ClassPeriodPicker', () => {
  it('lists only the periods in the set, in order, with names and times', () => {
    render(<Harness periodSet="Morning" />)
    const radios = screen.getAllByRole('radio')
    expect(radios).toHaveLength(3)
    expect(screen.getByRole('radiogroup', { name: 'Periods' })).toBeInTheDocument()
    const names = screen.getAllByText(/ · /).map((el) => el.textContent)
    expect(names).toEqual(['Period 1 · 6:00 – 6:40', 'Period 2 · 6:40 – 7:20', 'Tiffin · 7:20 – 7:50'])
    expect(screen.getByText('30 min')).toBeInTheDocument()
  })

  it('lists the periods with no set for null, and every period when no set is given', () => {
    const { unmount } = render(<Harness periodSet={null} />)
    expect(screen.getAllByRole('radio')).toHaveLength(1)
    expect(screen.getByText('Period 1 · 10:00 – 10:45')).toBeInTheDocument()
    unmount()
    render(<Harness />)
    expect(screen.getAllByRole('radio')).toHaveLength(4)
  })

  it('returns the chosen classPeriodId', () => {
    const spy = vi.fn()
    render(<Harness periodSet="Morning" spy={spy} />)
    fireEvent.click(screen.getByText('Period 2 · 6:40 – 7:20'))
    expect(spy).toHaveBeenLastCalledWith('m2')
    expect(screen.getAllByRole('radio')[1]).toBeChecked()
  })

  it('moves the choice with the arrow keys', async () => {
    const user = userEvent.setup()
    const spy = vi.fn()
    render(<Harness periodSet="Morning" spy={spy} />)
    await user.click(screen.getByText('Period 1 · 6:00 – 6:40'))
    await user.keyboard('{ArrowDown}')
    expect(spy).toHaveBeenLastCalledWith('m2')
  })

  it('has no free-text name; "New period" hands off to the caller', () => {
    const onCreate = vi.fn()
    render(<Harness periodSet="Morning" onCreate={onCreate} />)
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'New period' }))
    expect(onCreate).toHaveBeenCalledTimes(1)
  })

  it('leaves "New period" out without a creation path', () => {
    render(<Harness periodSet="Morning" />)
    expect(screen.queryByRole('button', { name: 'New period' })).not.toBeInTheDocument()
  })

  it('says so when a set has no periods, or the periods fail to load', () => {
    const { unmount } = render(<Harness periodSet="Evening" />)
    expect(screen.getByText('No periods yet.')).toBeInTheDocument()
    unmount()
    periods.result = { data: undefined, isLoading: false, isError: true }
    render(<Harness />)
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the periods. Try again.')
  })
})

describe('inPeriodSet', () => {
  it('matches set names trimmed, and treats a blank set as no set', () => {
    expect(inPeriodSet({ periodSet: ' Upper ' }, 'Upper')).toBe(true)
    expect(inPeriodSet({ periodSet: '' }, null)).toBe(true)
    expect(inPeriodSet({ periodSet: 'Upper' }, null)).toBe(false)
    expect(inPeriodSet({ periodSet: undefined }, undefined)).toBe(true)
  })
})
