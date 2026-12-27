import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { LeaveCalendar } from '../LeaveCalendar'

vi.mock('../../../../services/calendar.service', () => ({ getCalendarDates: () => Promise.resolve({ items: [] }) }))

const show = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <LeaveCalendar schoolId="sc" from="2026-12-31" to="2026-12-31" today="2026-12-27" onPick={vi.fn()} />
  </QueryClientProvider>,
)
const month = () => screen.getByRole('group').getAttribute('aria-label')
const turn = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }))

describe('the month a family picks leave days in', () => {
  afterEach(() => {
    cleanup()
    resetSchoolContext()
  })

  it('is the Bikram Sambat month at a school on that calendar', () => {
    broadcastSchoolChange('sc', 'active', { ...SYSTEM_DEFAULTS, calendarSystem: 'bikram_sambat' })
    show()
    expect(month()).toBe('Poush 2083')
    expect(screen.getByRole('button', { name: /16 Poush 2083/ })).toHaveTextContent(/^16$/)
    expect(screen.getByRole('button', { name: / 1 Poush 2083/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Mangsir|Magh/ })).not.toBeInTheDocument()
    turn(/next|leave\.nextMonth/i)
    expect(month()).toBe('Magh 2083')
    turn(/previous|leave\.previousMonth/i)
    turn(/previous|leave\.previousMonth/i)
    expect(month()).toBe('Mangsir 2083')
  })

  it('is the Gregorian month otherwise', () => {
    show()
    expect(month()).toBe('December 2026')
    expect(screen.getByRole('button', { name: /December 31, 2026/ })).toHaveTextContent(/^31$/)
  })
})
