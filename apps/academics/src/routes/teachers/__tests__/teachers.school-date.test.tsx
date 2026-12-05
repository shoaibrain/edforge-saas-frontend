import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'

vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../lib/api', () => ({
  apiGet: async (url: string) => (url === '/staff/summary' ? { total: 0, byEmploymentStatus: { active: 0 } } : { items: [], hasMore: false }),
}))

import { TeachersModule } from '../index'

const originalTz = process.env.TZ

describe('Teachers header', () => {
  beforeEach(() => {
    process.env.TZ = 'America/Chicago'
    vi.useFakeTimers({ toFake: ['Date'] })
    // 20:30 on Monday in Chicago is Tuesday morning in Kathmandu.
    vi.setSystemTime(new Date('2026-11-24T02:30:00Z'))
    broadcastSchoolChange('school-1', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
  })

  afterEach(() => {
    vi.useRealTimers()
    resetSchoolContext()
    process.env.TZ = originalTz
  })

  it("shows the school's date in its calendar, not the viewer's", () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <TeachersModule />
      </QueryClientProvider>,
    )
    expect(screen.getByText('Tuesday, 8 Mangsir 2083 · Nov 24')).toBeInTheDocument()
  })
})
