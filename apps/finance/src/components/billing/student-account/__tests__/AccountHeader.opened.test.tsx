import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), Link: ({ children }: { children: unknown }) => <a>{children as never}</a> }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: { date?: string }) => (o?.date ? `${k}|${o.date}` : k), i18n: { language: 'en' } }),
}))

import { AccountHeader } from '../AccountHeader'

describe('Account header', () => {
  it("names the day the account opened in the school's calendar and zone", () => {
    const settings = { ...SYSTEM_DEFAULTS, calendarSystem: 'bikram_sambat' as const, dateFormat: 'DD/MM/YYYY', timezone: 'Asia/Kathmandu' }
    // 20:00 UTC on 14 April is 01:45 on 15 April in Kathmandu: 2 Baishakh 2083.
    render(<AccountHeader studentId="st-1" name="A Student" openedAt="2026-04-14T20:00:00Z" canCollect={false} amount="" settings={settings} />)
    expect(screen.getByText('studentAccount.page.opened|2 Baishakh 2083')).toBeInTheDocument()
  })
})
