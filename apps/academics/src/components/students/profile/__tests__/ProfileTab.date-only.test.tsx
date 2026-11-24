import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'

vi.mock('@edforge/i18n', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTranslation: () => ({ t: (k: string, o?: { age?: number }) => (o?.age !== undefined ? `${o.age} yrs` : k), i18n: { language: 'en' } }),
}))

import { ProfileTab } from '../ProfileTab'

const student = { studentId: 's-1', firstName: 'Asha', lastName: 'Rai', dateOfBirth: '2013-05-10', enrollmentDate: '2026-09-23' } as never
const originalTz = process.env.TZ

// #371: a viewer west of UTC used to see both dates one day early.
describe('Profile date-only values', () => {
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

  it('shows the stored birthday and enrollment day, with the age from them', () => {
    render(<ProfileTab student={student} />)
    fireEvent.click(screen.getByRole('button', { name: 'privacy.showSensitive' }))
    expect(screen.getByText('May 10, 2013')).toBeInTheDocument()
    expect(screen.getByText('(13 yrs)')).toBeInTheDocument()
    expect(screen.getByText('September 23, 2026')).toBeInTheDocument()
  })

  it("shows them in a Bikram Sambat school's calendar with the Gregorian day second", () => {
    broadcastSchoolChange('school-1', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
    render(<ProfileTab student={student} />)
    fireEvent.click(screen.getByRole('button', { name: 'privacy.showSensitive' }))
    expect(screen.getByText('27 Baishakh 2070 · May 10, 2013')).toBeInTheDocument()
    expect(screen.getByText('7 Ashwin 2083 · Sep 23, 2026')).toBeInTheDocument()
  })
})
