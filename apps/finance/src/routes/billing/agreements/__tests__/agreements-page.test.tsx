/**
 * The Agreements page renders the band, the standing chips and the rows from
 * the whole school's agreements; a search reaches every standing; a row opens
 * the quick look; ended and test records say what they are.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'

const fixed = (total: number, ids: string[]) => ({ agreementType: 'fixed_total', totalAmount: total, allocation: ids.map((studentId) => ({ studentId, amount: total / ids.length })) })
const h = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn(), items: [] as unknown[], manages: true, error: null as unknown }))
const ITEMS = [
  { id: 'a1', title: 'Chaudhary siblings', status: 'active', studentIds: ['s1', 's2'], coveredFeeTypes: ['transport'], payer: { name: 'Santosh Chaudhary', phone: '9800000000' }, effectiveFrom: '2026-09-01', effectiveTo: '2027-06-30', createdAt: '2026-09-01', terms: fixed(20000, ['s1', 's2']), studentNames: [{ studentId: 's1', name: 'Aadesh Chaudhary' }, { studentId: 's2', name: 'Aashik Chaudhary' }], figures: { billed: 20000, collected: 17000, outstanding: 3000, lateInvoiceCount: 1 } },
  { id: 'a2', title: 'Ansel family', status: 'cancelled', studentIds: ['s3'], coveredFeeTypes: ['exam'], payer: { name: 'Salim Ansel' }, effectiveFrom: '2026-07-01', effectiveTo: '2027-06-30', createdAt: '2026-07-01', terms: fixed(30000, ['s3']), studentNames: [{ studentId: 's3', name: 'Aahil Ansel' }], figures: { billed: 30000, collected: 30000, outstanding: 0, lateInvoiceCount: 0 } },
  { id: 'a3', title: 'WAVE smoke (test)', status: 'draft', studentIds: ['s6'], coveredFeeTypes: ['transport'], payer: { name: 'QA Test Payer' }, effectiveFrom: '2026-11-08', effectiveTo: '2027-04-14', createdAt: '2026-11-08', terms: fixed(1000, ['s6']), studentNames: [{ studentId: 's6', name: 'Zz' }] },
]

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useSchoolAgreements: () => ({ data: h.error ? undefined : { items: h.items }, isSuccess: !h.error, isError: !!h.error, error: h.error, refetch: vi.fn() }),
    useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }] }),
  }
})
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-21', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat', numberFormat: 'south_asian', locale: 'ne-NP' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate, useSearch: () => h.search }))
vi.mock('@edforge/abac', async (original) => ({ ...(await original<object>()), usePersonas: () => ['accountant'], usePermission: (action: string) => action !== 'manage' || h.manages }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
  normalizePlatformLanguage: (l: string) => l,
}))

import AgreementsListPage from '../index'

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AgreementsListPage />
    </QueryClientProvider>,
  )

beforeEach(() => {
  h.search = {}
  h.items = ITEMS
  h.manages = true
  h.error = null
  h.navigate.mockReset()
})

describe('Agreements page', () => {
  it('is a linked page: one title, "‹ Finance" back at every width, and New agreement in its head (S10-04)', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'agreementsList.band' })).toBeTruthy()
    const back = screen.getByRole('link', { name: 'agreementsList.back' })
    expect(back.getAttribute('href')).toBe('/finance')
    expect(back.className).not.toMatch(/(^|\s)hidden(\s|$)/)
    fireEvent.click(back)
    expect(h.navigate).toHaveBeenCalledWith({ to: '/' })
    const news = screen.getAllByRole('button', { name: 'agreementsList.newAgreement' })
    fireEvent.click(news[0]!)
    expect(h.navigate).toHaveBeenLastCalledWith({ to: '/agreements/create' })
    // The band no longer carries the action: every New agreement is in the head.
    for (const b of news) expect(b.closest('header')).not.toBeNull()
  })

  it('reads for anyone who views billing; only who manages billing starts a new agreement (Round 4, C-08)', () => {
    h.manages = false
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'agreementsList.band' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'agreementsList.newAgreement' })).toBeNull()
  })

  it('a refused read shows no access, not a failed load with Try again', () => {
    h.error = { response: { status: 403 } }
    renderPage()
    expect(screen.queryByText('agreementsList.empty.error')).toBeNull()
    expect(screen.queryByRole('button', { name: 'agreementsList.empty.retry' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'agreementsList.chips.label' })).toBeNull()
  })

  it('opens on agreements in force, with chips that count every standing', () => {
    renderPage()
    expect(screen.getByText('Chaudhary siblings')).toBeTruthy()
    expect(screen.queryByText('Ansel family')).toBeNull()
    const chips = screen.getByRole('group', { name: 'agreementsList.chips.label' })
    expect(within(chips).getByRole('button', { name: /chips.in_force/ }).textContent).toContain('1')
    expect(within(chips).getByRole('button', { name: /chips.ended/ }).textContent).toContain('1')
    expect(within(chips).getByRole('button', { name: /chips.draft/ }).textContent).toContain('1')
  })

  it('a search reaches ended agreements, and a test record says so', () => {
    h.search = { q: 'salim' }
    renderPage()
    expect(screen.getByText('Ansel family')).toBeTruthy()
    h.search = { chip: 'all' }
    renderPage()
    expect(screen.getAllByText('agreementsList.table.test').length).toBe(1)
  })

  it('a row opens the quick look through the URL', () => {
    renderPage()
    fireEvent.click(screen.getByText('Chaudhary siblings'))
    const call = h.navigate.mock.calls.at(-1)?.[0] as { search: (prev: Record<string, unknown>) => Record<string, unknown> }
    expect(call.search({})).toMatchObject({ sel: 'a1' })
  })

  it('the quick look offers a payment when the family is behind', () => {
    h.search = { sel: 'a1' }
    renderPage()
    const panel = screen.getByRole('complementary', { name: 'agreementsList.quick.label' })
    expect(within(panel).getByRole('button', { name: 'agreementsList.quick.pay' })).toBeTruthy()
    expect(within(panel).getByText(/quick.behindTitle/)).toBeTruthy()
  })
})
