import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import type { FamilySummaryResponse } from '@edforge/types'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: unknown }) => <a>{children as never}</a>,
  useNavigate: () => vi.fn(),
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: { date?: string; amount?: string; name?: string }) => (o?.date ? `${k}|${o.date}` : o?.amount ? `${k}|${o.amount}` : o?.name ? `${k}|${o.name}` : k),
    i18n: { language: 'en' },
  }),
}))

import { AccountHeader } from '../AccountHeader'

const settings = { ...SYSTEM_DEFAULTS, calendarSystem: 'bikram_sambat' as const, dateFormat: 'DD/MM/YYYY', timezone: 'Asia/Kathmandu' }
const money = (n: number) => `NPR ${n.toLocaleString('en-IN')}`
afterEach(cleanup)

describe('Account header', () => {
  it("names the day the account opened in the school's calendar and zone", () => {
    // 20:00 UTC on 14 April is 01:45 on 15 April in Kathmandu: 2 Baishakh 2083.
    render(<AccountHeader studentId="st-1" name="A Student" openedAt="2026-04-14T20:00:00Z" schoolId="s" canCollect={false} settings={settings} />)
    expect(screen.getByText('studentAccount.page.opened|2 Baishakh 2083')).toBeInTheDocument()
  })

  it('leads with the photo and the name, the family with what each child owes, and what the account owes at hero size', () => {
    const family = {
      familyId: 'fam-1',
      familyName: 'Sharma',
      members: [
        { studentId: 'st-1', studentName: 'Aarav Sharma', balance: 6300 },
        { studentId: 'st-2', studentName: 'Aditi Sharma', balance: 2200 },
      ],
    } as unknown as FamilySummaryResponse
    render(<AccountHeader studentId="st-1" name="Aarav Sharma" gradeLevel="4" schoolId="s" canCollect settings={settings} family={family} money={money} balance={6300} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Aarav Sharma' })).toBeInTheDocument()
    expect(document.querySelector('img, [role="img"], span[aria-hidden="true"]')).toBeTruthy()
    expect(screen.getByText('accountPage.family.with|Sharma')).toBeInTheDocument()
    expect(screen.getByText(/Aditi/)).toBeInTheDocument()
    const owes = screen.getByRole('region', { name: 'accountPage.owes' })
    expect(owes.querySelector('p.figure-hero')?.textContent).toBe('NPR6,300')
    expect(screen.getByText('accountPage.take|NPR 6,300')).toBeInTheDocument()
  })

  it('in credit, says so', () => {
    render(<AccountHeader studentId="st-1" name="Aarav Sharma" schoolId="s" canCollect={false} settings={settings} money={money} balance={-500} />)
    expect(screen.getByText('accountPage.inCredit')).toBeInTheDocument()
    expect(screen.queryByText(/accountPage.take/)).toBeNull()
  })
})
