/**
 * FIN-3.1 review: when the tenant's settings cannot be loaded, the layout
 * says so and offers a retry, and the school's "today" is not the seed's UTC.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

const h = vi.hoisted(() => ({ apiGet: vi.fn() }))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ schoolId: 'school-1', resolvedSettings: null }),
  onSchoolChange: () => () => undefined,
}))
vi.mock('@edforge/api-client', () => ({ apiGet: h.apiGet }))
vi.mock('../../stores/app.store', () => {
  const state = { activeSchoolId: 'school-1', setActiveSchoolId: () => undefined }
  const useAppStore = Object.assign(() => state, { getState: () => state })
  return { useAppStore }
})

import { FinanceLayout } from '../FinanceLayout'
import { useSchoolToday } from '../../hooks/useSchoolToday'

function Today() {
  return <p data-testid="today">{useSchoolToday()}</p>
}

const originalTz = process.env.TZ

beforeEach(() => {
  process.env.TZ = 'UTC'
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-12T19:00:00Z')) // 00:45 on 13 Nov in Kathmandu
  h.apiGet.mockReset()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  process.env.TZ = originalTz
})

describe('FinanceLayout when the settings fail to load', () => {
  it('says so, keeps the device day as today, and recovers on retry', async () => {
    h.apiGet.mockRejectedValueOnce(new Error('network'))
    await act(async () => {
      render(
        <FinanceLayout>
          <Today />
        </FinanceLayout>,
      )
    })

    expect(screen.getByRole('alert').textContent).toContain('financeLayout.settingsFailed.message')
    expect(screen.getByTestId('today').textContent).toBe('2026-11-12')

    h.apiGet.mockResolvedValueOnce({ regional: { defaultTimezone: 'Asia/Kathmandu', defaultCurrency: 'NPR' } })
    await act(async () => {
      fireEvent.click(screen.getByText('financeLayout.settingsFailed.retry'))
    })

    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByTestId('today').textContent).toBe('2026-11-13')
  })

  it('a successful load shows no banner and uses the tenant time zone', async () => {
    h.apiGet.mockResolvedValueOnce({ regional: { defaultTimezone: 'Asia/Kathmandu' } })
    await act(async () => {
      render(
        <FinanceLayout>
          <Today />
        </FinanceLayout>,
      )
    })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByTestId('today').textContent).toBe('2026-11-13')
  })
})
