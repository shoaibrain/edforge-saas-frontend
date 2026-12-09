/**
 * Payments on a phone (#717 A3, M2): the month's total from the server and
 * its method split, the payments by day with each day's total, a neutral
 * Voided badge, and a row that opens its receipt. No table.
 *
 * The one data view (#756 §6.5, P4): the toolbar, Method and Day in the sheet
 * with a live count of the rows it then shows (OR within a group, AND across),
 * chips, a desktop `method` link read as a chip, and the filtered-empty state.
 * To check (maybe recorded twice, part refunded, voided) is a group too, and
 * a desktop `flag` link opens as its chip.
 *
 * Upright the rows are board F2's (#765): the day's name alone over each day,
 * and one line "Grade 6 · R-1182 · Cash" whose method always shows. On its
 * side the phone keeps each day's total and the receipt on its own line.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetViewport, setLandscapePhone, setPhone } from '../../../../../../../../test-utils/phone'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import en from '@edforge/i18n/locales/en/payments.json'
import type * as I18n from '@edforge/i18n'

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  search: {} as Record<string, unknown>,
  rows: [] as unknown[],
  history: { isLoading: false, isError: false },
  summaryCalls: [] as unknown[][],
  exportCsv: vi.fn(),
}))

vi.mock('@edforge/finance-services', () => ({
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], isError: false, refetch: vi.fn() }),
  useSchoolPaymentHistory: () => ({ data: h.rows, ...h.history, refetch: vi.fn() }),
  usePaymentsSummary: (...args: unknown[]) => (
    h.summaryCalls.push(args),
    { data: { completed: { count: 3, amount: 15500 }, partiallyRefunded: { count: 0, amount: 0, refundedAmount: 0, netAmount: 0 }, refunded: { count: 0, amount: 0 }, netCollected: 15500 }, isError: false }
  ),
  useExportPaymentsCsv: h.exportCsv,
}))
vi.mock('../../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's-1' }) }))
vi.mock('../../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-22', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', locale: 'en-US', calendarSystem: 'gregorian', numberFormat: 'south_asian', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate, useSearch: () => h.search }))
vi.mock('@edforge/i18n', () => {
  const t = (key: string, options: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Record<string, unknown>>((node, part) => ((node?.[part] as Record<string, unknown>) ?? {}), en as Record<string, unknown>)
    const plural = typeof options.count === 'number' ? parent[`${leaf}_${options.count === 1 ? 'one' : 'other'}`] : undefined
    const text = (plural ?? parent[leaf]) as unknown
    if (typeof text !== 'string') return key
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]))
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) }
})

import PaymentsPage from '../../index'

const pay = (id: string, receipt: string, name: string, at: string, amount: number, extra: Record<string, unknown> = {}) => ({
  id, receiptNumber: receipt, studentName: name, amount, gateway: 'cash', status: 'completed', paidAt: at.slice(0, 10), createdAt: at, refunds: [], metadata: {}, ...extra,
})

beforeAll(async () => {
  setPhone()
  const { initI18n } = await vi.importActual<typeof I18n>('@edforge/i18n')
  await initI18n().changeLanguage('en')
})
afterAll(() => resetViewport())
beforeEach(() => {
  cleanup()
  h.navigate.mockReset()
  h.exportCsv.mockReset()
  h.search = {}
  h.history = { isLoading: false, isError: false }
  h.summaryCalls = []
  h.rows = [
    pay('p1', 'R-1182', 'Rohan Shrestha', '2026-11-22T05:55:00Z', 8000, { gradeLevel: '6' }),
    pay('p2', 'R-1181', 'Pooja Karki', '2026-11-22T05:10:00Z', 7500, { gateway: 'bank_transfer', gradeLevel: 'Unknown' }),
    pay('p3', 'R-1176', 'Sunita Lama', '2026-11-20T08:35:00Z', 25000, { gateway: 'cheque' }),
    pay('p4', 'R-1175', 'Kiran Rai', '2026-11-20T06:00:00Z', 3000, { status: 'cancelled', metadata: { voidedAt: '2026-11-20T07:00:00Z' } }),
  ]
})

/** The receipt part of an upright payment line: after a grade it carries its " · " in front. */
const receiptPart = (root: HTMLElement, receipt: string) =>
  [...root.querySelectorAll<HTMLElement>('[data-part="receipt"]')].find((e) => e.textContent?.replace(/^ · /, '') === receipt) as HTMLElement

const navigatedSearch = () => {
  const call = h.navigate.mock.calls.at(-1)?.[0] as { search: (prev: Record<string, unknown>) => Record<string, unknown> }
  return call.search({})
}

describe('PhonePayments', () => {
  it('renders the phone list, not the desktop table, with the month total from the server', () => {
    render(<PaymentsPage />)
    expect(screen.getByPlaceholderText('Search payments')).toBeTruthy()
    expect(document.querySelector('table')).toBeNull()
    expect(h.exportCsv).not.toHaveBeenCalled()
    expect(h.summaryCalls).toHaveLength(1)
    // Upright there is no month picker (F2): the month is the sheet's (#777 QA 11a), and the line says what it counts (QA 6c).
    expect(screen.queryByRole('button', { name: /Change month/ })).toBeNull()
    // The list board's summary line (S8-01, L-19): the server's figure for the period, the split one tap away.
    const line = screen.getByRole('list', { name: en.paymentsMonth.band })
    expect(line.textContent).toMatch(/2083: NPR 15,500.*3 payments/)
    const summary = screen.getByRole('button', { name: /Summary/ })
    expect(summary.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText(en.paymentsMonth.collected.bar)).toBeNull()
    fireEvent.click(summary)
    expect(summary.getAttribute('aria-expanded')).toBe('true')
    const panel = document.getElementById(summary.getAttribute('aria-controls')!)!
    expect(panel.textContent).toMatch(/Cash .* · Bank transfer .* · Cheque /)
    expect(within(panel).getByText(en.paymentsMonth.drawer.label)).toBeTruthy()
  })

  it('upright, the month is a single-choice Month group in the sheet; the list and the count span the year until one is chosen (#777 QA 11a)', () => {
    h.rows = [...h.rows, pay('p5', 'R-1101', 'Test Student', '2026-10-05T05:00:00Z', 4000)]
    render(<PaymentsPage />)
    expect(screen.getByText('R-1101')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    const sheet = screen.getByRole('dialog', { name: 'Filters' })
    const month = within(sheet).getByRole('radiogroup', { name: 'Month' })
    expect(within(month).getAllByRole('radio').map((c) => c.textContent)).toEqual(['October 2026', 'November 2026'])
    expect(within(sheet).getByRole('button', { name: 'Show 5 results' })).toBeTruthy()
    fireEvent.click(within(month).getByRole('radio', { name: 'November 2026' }))
    expect(within(sheet).getByRole('button', { name: 'Show 4 results' })).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Show 4 results' }))
    expect(navigatedSearch()).toMatchObject({ filters: 'month:2026-11', month: undefined })
  })

  it('upright, a month link opens as the Month chip, and the summary counts that month', () => {
    h.rows = [...h.rows, pay('p5', 'R-1101', 'Test Student', '2026-10-05T05:00:00Z', 4000)]
    h.search = { month: '2026-11' }
    render(<PaymentsPage />)
    expect(screen.getByRole('button', { name: 'Remove filter November 2026' })).toBeTruthy()
    expect(screen.queryByText('R-1101')).toBeNull()
    expect(screen.getByRole('list', { name: en.paymentsMonth.band }).textContent).toMatch(/November 2026: NPR 15,500.*3 payments/)
    expect(h.summaryCalls.at(-1)?.[1]).toMatchObject({ from: '2026-11-01' })
  })

  it('on its side, keeps the month picker', () => {
    setLandscapePhone()
    try {
      render(<PaymentsPage />)
      expect(screen.getByRole('button', { name: /Change month, now November 2026/ })).toBeTruthy()
      expect(screen.getByText(/15,500 from 3 payments · Cash/)).toBeTruthy()
    } finally {
      setPhone()
    }
  })

  it("upright, groups the payments under the day's name alone, each row one line of grade, receipt and method (F2)", () => {
    render(<PaymentsPage />)
    const today = screen.getByRole('region', { name: 'Today' })
    expect(within(today).getByRole('heading').textContent).toBe('Today')
    expect(today.textContent).not.toMatch(/NPR 15,500/)
    expect(within(today).getByText('Rohan Shrestha')).toBeTruthy()
    expect(today.querySelector('[data-initials="RS"]')?.getAttribute('aria-hidden')).toBe('true')
    const line = receiptPart(today, 'R-1182').parentElement as HTMLElement
    expect(line.textContent).toBe('Grade 6 · R-1182 · Cash')
    // The method always shows whole (#777 QA 4); a long receipt number gives way first, the grade last (A-3).
    expect(line.querySelector('[data-part="method"]')?.className).toContain('flex-none')
    expect(line.querySelector('[data-part="method"]')?.className).not.toContain('text-ellipsis')
    expect(receiptPart(today, 'R-1182').className).toContain('shrink-[1000]')
    expect(line.querySelector('[data-part="grade"]')?.className).toMatch(/text-ellipsis.* shrink$/)
    // No grade on the payment, no grade on the line; the method in the sheet's own word.
    expect((within(today).getByText('R-1181').parentElement as HTMLElement).textContent).toBe('R-1181 · Bank')
    const earlier = screen.getByRole('region', { name: 'November 20, 2026' })
    expect(within(earlier).getByRole('heading').textContent).toBe('November 20, 2026')
    expect((within(earlier).getByText('R-1176').parentElement as HTMLElement).textContent).toBe('R-1176 · Cheque')
    const voided = within(earlier).getByText(en.receiptDetail.state.voided)
    expect(voided.className).toContain('background-tertiary')
  })

  it('keeps the method whole beside a grade and a long receipt number, with any flag after it (#777 QA 4)', () => {
    h.rows = [pay('p9', 'RCP-420-2612-0006', 'Test Student', '2026-11-22T05:55:00Z', 8000, { gradeLevel: '8', refunds: [{ amount: 1000, status: 'completed' }], status: 'partially_refunded' })]
    render(<PaymentsPage />)
    const line = receiptPart(document.body, 'RCP-420-2612-0006').parentElement as HTMLElement
    expect([...line.children].map((c) => c.getAttribute('data-part'))).toEqual(['grade', 'receipt', 'method', 'flags'])
    expect(line.querySelector('[data-part="method"]')?.textContent).toBe(' · Cash')
    expect(line.textContent).toBe('Grade 8 · RCP-420-2612-0006 · Cash · refunded')
    // The receipt gives way first, then the flag; the grade last.
    expect(line.querySelector('[data-part="flags"]')?.className).toContain('shrink-[100]')
  })

  it('leaves out a blank part with its separator: no empty "· " for a blank section or receipt (#777 A-3)', () => {
    h.rows = [
      pay('b1', 'RCP-420-2612-0005', 'Test Student', '2026-11-22T05:55:00Z', 8000, { gradeLevel: 'Grade 8 · ' }),
      pay('b2', '  ', 'Test Student 2', '2026-11-22T05:10:00Z', 7000, { gradeLevel: '8' }),
    ]
    render(<PaymentsPage />)
    const today = screen.getByRole('region', { name: 'Today' })
    const first = receiptPart(today, 'RCP-420-2612-0005').parentElement as HTMLElement
    expect(first.textContent).toBe('Grade 8 · RCP-420-2612-0005 · Cash')
    expect([...first.children].every((c) => c.textContent?.replace(/[\s·]/g, ''))).toBe(true)
    const second = [...today.querySelectorAll('[data-part="grade"]')].map((g) => g.parentElement as HTMLElement).find((l) => !l.querySelector('[data-part="receipt"]')) as HTMLElement
    expect(second.textContent).toBe('Grade 8 · Cash')
    expect([...second.children].map((c) => c.getAttribute('data-part'))).toEqual(['grade', 'method'])
  })

  it("on its side, keeps each day's total and the receipt on its own line", () => {
    setLandscapePhone()
    try {
      render(<PaymentsPage />)
      const today = screen.getByRole('region', { name: /Today/ })
      expect(today.textContent).toMatch(/NPR 15,500/)
      expect(within(today).getByText(/^Cash · \d\d:\d\d$/)).toBeTruthy()
      expect(within(today).getByText('R-1182').className).toContain('block')
      expect(within(today).queryByText(/Grade 6/)).toBeNull()
      const earlier = screen.getByRole('region', { name: /November 20, 2026/ })
      expect(earlier.textContent).toMatch(/NPR 25,000/)
    } finally {
      setPhone()
    }
  })

  it('Show more names the real remainder: 26 payments show 25 and "Show 1 more" (#777 A-4)', () => {
    h.rows = Array.from({ length: 26 }, (_, i) => pay(`q${i}`, `R-${2000 + i}`, `Student ${i}`, `2026-11-${String(1 + (i % 20)).padStart(2, '0')}T05:00:00Z`, 1000))
    render(<PaymentsPage />)
    expect(screen.getByText('25 of 26')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Show 25 more' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show 1 more' }))
    // The page is the URL's, as on the desktop pager (S8-01): crossing 768 px keeps it.
    expect(navigatedSearch()).toEqual({ page: 2 })
    cleanup()
    h.search = { page: 2 }
    render(<PaymentsPage />)
    expect(screen.getByText('26 of 26')).toBeTruthy()
    expect(screen.getByText('R-2025')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Show \d+ more$/ })).toBeNull()
  })

  it('a row opens its receipt', () => {
    render(<PaymentsPage />)
    fireEvent.click(screen.getByRole('link', { name: /Rohan Shrestha/ }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/payments/$paymentId/receipt', params: { paymentId: 'p1' } })
  })

  it('filters by Method and Day in one sheet, counting the rows it then shows', () => {
    render(<PaymentsPage />)
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    const sheet = screen.getByRole('dialog', { name: 'Filters' })
    expect(within(within(sheet).getByRole('group', { name: 'Method' })).getAllByRole('checkbox').map((c) => c.textContent)).toEqual(['Cash', 'Bank', 'Cheque'])
    expect(within(within(sheet).getByRole('group', { name: 'Day' })).getAllByRole('checkbox').map((c) => c.textContent)).toEqual(['Today', 'Yesterday'])
    expect(within(sheet).getByRole('button', { name: 'Show 4 results' })).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('checkbox', { name: 'Cash' }))
    fireEvent.click(within(sheet).getByRole('checkbox', { name: 'Cheque' }))
    expect(within(sheet).getByRole('button', { name: 'Show 3 results' })).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('checkbox', { name: 'Today' }))
    expect(within(sheet).getByRole('button', { name: 'Show 1 result' })).toBeTruthy()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Show 1 result' }))
    expect(navigatedSearch()).toMatchObject({ filters: 'method:cash,cheque;day:today', method: undefined, flag: undefined })
  })

  it('reads a desktop method link as a chip, and the chip takes it off', () => {
    h.search = { method: 'cheque' }
    render(<PaymentsPage />)
    expect(screen.getByText('Sunita Lama')).toBeTruthy()
    expect(screen.queryByText('Rohan Shrestha')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter Cheque' }))
    expect(navigatedSearch()).toMatchObject({ filters: undefined, method: undefined })
  })

  it('opens a desktop flag link as a chip: ?flag=twice lists only the receipts that may be one payment twice', () => {
    const twin = (id: string, receipt: string, name: string, at: string) => pay(id, receipt, name, at, 5000, { invoiceId: 'inv-9' })
    h.rows = [...h.rows, twin('t1', 'R-1190', 'Student Eight', '2026-11-21T04:00:00Z'), twin('t2', 'R-1191', 'Student Nine', '2026-11-21T04:05:00Z')]
    h.search = { flag: 'twice' }
    render(<PaymentsPage />)
    expect(screen.getAllByRole('link').map((a) => a.textContent?.match(/Student (?:Eight|Nine)|Rohan Shrestha|Pooja Karki|Sunita Lama|Kiran Rai/)?.[0])).toEqual(['Student Nine', 'Student Eight'])
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter Maybe recorded twice' }))
    expect(navigatedSearch()).toMatchObject({ filters: undefined, flag: undefined })
    fireEvent.click(screen.getByRole('button', { name: /^Filters/ }))
    const sheet = screen.getByRole('dialog', { name: 'Filters' })
    const check = within(within(sheet).getByRole('group', { name: 'To check' })).getAllByRole('checkbox')
    expect(check.map((c) => [c.textContent, c.getAttribute('aria-checked')])).toEqual([['Maybe recorded twice', 'true'], ['Voided', 'false']])
  })

  it('search finds a family payment by any invoice it paid, not only its "2 invoices" label', () => {
    h.rows = [
      pay('fam', 'RCP-0003', 'Aarav Sharma, Sita Sharma', '2026-11-22T05:55:00Z', 9000, {
        targets: [
          { kind: 'invoice', invoiceId: 'inv-1', invoiceNumber: 'INV-2082-0001', studentId: 's1', studentName: 'Aarav Sharma', amount: 5000 },
          { kind: 'invoice', invoiceId: 'inv-2', invoiceNumber: 'INV-2082-0002', studentId: 's2', studentName: 'Sita Sharma', amount: 4000 },
        ],
      }),
      pay('one', 'RCP-0004', 'Ram Thapa', '2026-11-22T06:55:00Z', 500, { invoiceNumber: 'INV-2082-0003' }),
    ]
    h.search = { q: 'inv-2082-0002' }
    render(<PaymentsPage />)
    expect(receiptPart(document.body, 'RCP-0003')).toBeTruthy()
    expect(screen.queryByText(/RCP-0004/)).toBeNull()
  })

  it('says when nothing matches, and when the payments fail to load', () => {
    h.search = { q: 'nobody' }
    const { unmount } = render(<PaymentsPage />)
    expect(screen.getByText('No payments match these filters')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(navigatedSearch()).toMatchObject({ q: undefined, filters: undefined })
    unmount()
    h.search = {}
    h.history = { isLoading: false, isError: true }
    render(<PaymentsPage />)
    expect(screen.getByText(en.paymentsMonth.error.title)).toBeTruthy()
  })
})
