import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'

const year = { yearId: 'y83', name: '2083', startDate: '2026-04-14', endDate: '2027-04-13', status: 'active', isCurrent: true }

vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../hooks', () => ({
  useAcademicYears: () => ({ data: [year], isLoading: false, isError: false, refetch: vi.fn() }),
  useCurrentAcademicYear: () => ({ data: year }),
  useSetCurrentAcademicYear: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateAcademicYearStatus: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

import { CalendarModule } from '../index'

const originalTz = process.env.TZ

describe('Academic calendar dates', () => {
  beforeEach(() => {
    process.env.TZ = 'America/Chicago'
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-24T02:30:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
    resetSchoolContext()
    process.env.TZ = originalTz
  })

  it('shows a year in Bikram Sambat with the Gregorian range second, and the school today', () => {
    broadcastSchoolChange('school-1', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
    render(<CalendarModule />)
    expect(screen.getByText('1 Baishakh 2083 – 30 Chaitra 2083')).toBeInTheDocument()
    expect(screen.getByText('Apr 14, 2026 – Apr 13, 2027')).toBeInTheDocument()
    expect(screen.getByText('Tuesday, 8 Mangsir 2083 · Nov 24')).toBeInTheDocument()
  })

  it('shows a Gregorian school its own calendar', () => {
    broadcastSchoolChange('school-1', 'active', { ...SYSTEM_DEFAULTS, timezone: 'America/Chicago' })
    render(<CalendarModule />)
    expect(screen.getByText('Apr 14, 2026 – Apr 13, 2027')).toBeInTheDocument()
    expect(screen.getByText('Monday, November 23, 2026')).toBeInTheDocument()
  })
})
