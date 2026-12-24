import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CALENDAR_ERROR_WORDS, CalendarEmpty, CalendarSkeleton, ClassWallSkeleton } from '..'

describe('CalendarEmpty', () => {
  it('gives whoever sets the calendar up the public holidays to check, with the page’s buttons', () => {
    render(
      <CalendarEmpty
        school="Alder Ridge"
        start={{
          year: '2026–27',
          source: 'the federal list',
          holidays: [
            { id: 'a', when: 'Nov 25 to 27', name: 'Thanksgiving break', days: 3 },
            { id: 'b', when: 'Jan 18', name: 'Martin Luther King Jr. Day', days: 1 },
          ],
          rest: 'And the rest of the year, from August to June',
          actions: <button type="button">Check the 2026–27 holidays</button>,
        }}
      />,
    )
    const card = screen.getByRole('region', { name: 'Start with the 2026–27 public holidays' })
    expect(within(card).getAllByRole('listitem').map((row) => row.textContent)).toEqual(['Nov 25 to 27Thanksgiving break3 days', 'Jan 18Martin Luther King Jr. Day1 day', 'And the rest of the year, from August to June'])
    expect(within(card).getByRole('button', { name: 'Check the 2026–27 holidays' })).toBeInTheDocument()
  })

  it('tells everyone else what will come, with nothing to press', () => {
    render(<CalendarEmpty school="Alder Ridge" />)
    const card = screen.getByRole('region', { name: 'Alder Ridge hasn’t added its dates yet' })
    expect(within(card).queryByRole('list')).not.toBeInTheDocument()
    expect(within(card).queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('calendar skeletons', () => {
  it('draws the rows the view asks for, and says nothing aloud', () => {
    const { container, rerender } = render(<CalendarSkeleton rows={8} />)
    expect(container.querySelectorAll('[data-skeleton]')).toHaveLength(16)
    rerender(<ClassWallSkeleton />)
    expect(container).toHaveTextContent('')
    expect(container.querySelectorAll('[data-skeleton]:not([aria-hidden])')).toHaveLength(0)
  })
})

it('names the layers that didn’t load', () => {
  expect(CALENDAR_ERROR_WORDS.layers(['Fees'])).toBe('Couldn’t load the Fees layer. Everything else on the calendar is up to date.')
  expect(CALENDAR_ERROR_WORDS.layers(['Exams', 'Fees'])).toBe('Couldn’t load the Exams and Fees layers. Everything else on the calendar is up to date.')
})
