import { describe, it, expect, vi, afterEach } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const h = vi.hoisted(() => ({ screen: 'desktop' as 'phone' | 'tablet' | 'desktop' }))
vi.mock('@edforge/ui', async (original) => ({ ...(await original<object>()), useBreakpoint: () => h.screen }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}))
vi.mock('../../../hooks/useLocalNumbers', () => ({ useLocalNumbers: () => ({ num: (n: number) => String(n), vals: (o?: object) => o }) }))

import { DailyCollectionsChart } from '../DailyCollectionsChart'
import type { FinanceOverview } from '../useFinanceOverview'

const day = (date: string, collected: number) => ({ date, collected, paymentCount: collected > 0 ? 1 : 0, byMethod: { cash: collected, bank: 0, cheque: 0, wallet: 0 } })
const data = (days?: ReturnType<typeof day>[], calendarSystem = 'gregorian') =>
  ({ server: days ? { dailyCollections: days } : {}, settings: { calendarSystem }, currency: { formatShort: (n: number) => `Rs ${n}` } }) as unknown as FinanceOverview

afterEach(() => {
  cleanup()
  h.screen = 'desktop'
})

describe('DailyCollectionsChart', () => {
  it('draws nothing when the server sends no days', () => {
    const { container } = render(<DailyCollectionsChart data={data()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shades the month on a wide screen', () => {
    render(<DailyCollectionsChart data={data([day('2026-12-01', 100), day('2026-12-02', 400), day('2026-12-03', 0)])} />)
    expect(screen.getAllByText('overviewPage.charts.daily.title').length).toBeGreaterThan(0)
    expect(document.querySelector('[data-heat="4"]')).not.toBeNull()
    expect(document.querySelector('[data-heat="1"]')).not.toBeNull()
  })

  it('shows the latest days as columns on a phone', () => {
    h.screen = 'phone'
    render(<DailyCollectionsChart data={data([day('2026-12-01', 100), day('2026-12-02', 400)])} />)
    expect(screen.getByText('overviewPage.charts.daily.titlePhone')).toBeInTheDocument()
    expect(document.querySelector('[data-heat]')).toBeNull()
  })

  it('names the weekdays over the calendar', () => {
    render(<DailyCollectionsChart data={data([day('2026-12-01', 100)])} />)
    expect(screen.getByText('Sun')).toBeInTheDocument()
    expect(screen.getByText('Sat')).toBeInTheDocument()
  })

  it('shows columns with their amounts on a tablet too', () => {
    h.screen = 'tablet'
    render(<DailyCollectionsChart data={data([day('2026-12-01', 100), day('2026-12-02', 400)])} />)
    expect(screen.getAllByText('Rs 400').length).toBeGreaterThan(0)
    expect(document.querySelector('[data-heat]')).toBeNull()
  })

  it('reads days in Bikram Sambat on a BS school', () => {
    render(<DailyCollectionsChart data={data([day('2026-12-16', 100), day('2026-12-17', 50)], 'bikram_sambat')} />)
    expect(screen.getAllByText(/Poush/).length).toBeGreaterThan(0)
    expect(screen.queryByText(/^Dec 16/)).toBeNull()
    expect(document.querySelector('[data-heat="4"]')).not.toBeNull()
  })

  it('numbers phone columns by the BS day on a BS school', () => {
    h.screen = 'phone'
    render(<DailyCollectionsChart data={data([day('2026-12-16', 100)], 'bikram_sambat')} />)
    expect(screen.getAllByText('1').length).toBeGreaterThan(0)
  })
})
