/**
 * A date-only value is a calendar day. Read as UTC midnight it renders as
 * the day before anywhere west of UTC — a receipt paid on 2026-06-11 showed
 * "Jun 10". The process time zone is pinned west of UTC to catch that.
 */
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ i18n: { language: 'en' } }),
}))

import { DateDisplay } from '../DateDisplay'

const originalTz = process.env.TZ

beforeAll(() => {
  process.env.TZ = 'America/Chicago'
})
afterAll(() => {
  process.env.TZ = originalTz
})
afterEach(cleanup)

describe('DateDisplay', () => {
  it('shows a date-only value as that calendar day', () => {
    render(<DateDisplay date="2026-06-11" format="long" />)
    expect(screen.getByText('June 11, 2026')).toBeTruthy()
  })

  it('still reads a full timestamp as a moment in time', () => {
    render(<DateDisplay date="2026-06-11T18:30:00" format="long" />)
    expect(screen.getByText('June 11, 2026')).toBeTruthy()
  })

  it('never shows a fake BS date outside the BS range', () => {
    render(<DateDisplay date="2083-07-23" calendar="bs" />)
    expect(screen.getByText('07/23/2083 AD')).toBeTruthy()
  })

  it('shows only the AD date in dual mode outside the BS range', () => {
    render(<DateDisplay date="2083-07-23" showDual format="long" />)
    expect(screen.getByText('Jul 23, 2083')).toBeTruthy()
  })
})
