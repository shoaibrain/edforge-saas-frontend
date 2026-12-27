/** A Bikram Sambat school reads what is due in its own calendar, not as a numeric Gregorian date. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import type * as I18n from '@edforge/i18n'
import { OwedItemLine } from '../OwedItemLine'

vi.mock('@edforge/i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof I18n>()),
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))
vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: React.ReactNode }) => <a href="#x">{children}</a> }))

afterEach(cleanup)

describe('OwedItemLine', () => {
  it('names the due day in the school calendar', () => {
    const settings = { calendarSystem: 'bikram_sambat', timezone: 'Asia/Kathmandu', dateFormat: 'DD/MM/YYYY', locale: 'en-US', enableDualDateDisplay: false } as ResolvedSettings
    const item = { key: 'i', kind: 'invoice', invoiceId: 'i', invoiceNumber: 'INV-1', label: '', dueDate: '2026-12-24', amountDue: 100, total: 100, state: 'due', daysLate: 0 } as const
    render(<OwedItemLine item={item} format={(n) => String(n)} settings={settings} />)
    expect(screen.getByText(/studentAccount\.owed\.due/)).toHaveTextContent('2083')
    expect(screen.queryByText(/2026/)).not.toBeInTheDocument()
  })
})
