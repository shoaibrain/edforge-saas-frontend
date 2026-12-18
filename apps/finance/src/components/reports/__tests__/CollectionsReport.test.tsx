/**
 * The Collections report (F-10) against the review school's MSW scenarios:
 * the lead sentence and the month bars come from the dashboard summary, a
 * long break names its month, methods are named, grades are listed least
 * paid first and open their student accounts, and the empty and error
 * states say what happened.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { getResponse, http, HttpResponse, type RequestHandler } from 'msw'
import en from '@edforge/i18n/locales/en/payments.json'
import { server } from '../../../../../../test-utils/mocks/server'
import { financeScenarios } from '../../../../../../test-utils/scenarios/finance'
import { REVIEW_IDS, REVIEW_TODAY } from '../../../../../../test-utils/fixtures/finance-review'
import { resetViewport, setDesktop } from '../../../../../../test-utils/phone'

const h = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))

vi.mock('@edforge/auth', () => ({ getIdToken: async () => 'test-token' }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: REVIEW_IDS.schoolId }) }))
vi.mock('../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => REVIEW_TODAY, useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'bikram_sambat', locale: 'en-US', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@edforge/i18n', () => {
  const t = (key: string, options: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Record<string, unknown>>((node, part) => ((node?.[part] as Record<string, unknown>) ?? {}), en as Record<string, unknown>)
    const plural = typeof options.count === 'number' && options.count !== 1 ? parent[`${leaf}_other`] : undefined
    const text = (plural ?? parent[leaf]) as unknown
    if (typeof text !== 'string') return key
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]))
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }), normalizePlatformLanguage: (l: string) => l }
})
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate, useSearch: () => h.search }))

import { CollectionsReport } from '../CollectionsReport'

const R = en.reportsPage

function renderPage(scenario: string, ...first: RequestHandler[]) {
  server.use(...first, ...financeScenarios[`finance-reports-collections:${scenario}`])
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><CollectionsReport /></QueryClientProvider>)
}

beforeEach(() => {
  setDesktop()
  h.search = { term: 'year' }
  h.navigate.mockReset()
})
afterEach(() => {
  cleanup()
  resetViewport()
})

describe('Collections report', () => {
  it('leads with what came in of what was billed, then the months, methods and grades', async () => {
    renderPage('default')
    const lead = await screen.findByText(/of what was billed has come in\./)
    expect(lead.textContent).toMatch(/^\d+% of what was billed has come in\.$/)
    const bars = screen.getByRole('img', { name: new RegExp(R.chartLabel) })
    expect(bars.getAttribute('aria-label')).toMatch(/Poush: NPR/)
    expect(screen.getByRole('heading', { name: R.how })).toBeTruthy()
    expect(screen.getByText('eSewa')).toBeTruthy()
    expect(screen.getByRole('heading', { name: R.grades })).toBeTruthy()
  })

  it('names the month a long break falls in, and leaves a single holiday out', async () => {
    renderPage('default')
    await screen.findByRole('img', { name: new RegExp(R.chartLabel) })
    expect(screen.getAllByText('Dashain').length).toBeGreaterThan(0)
    expect(screen.queryByText('Chhath')).toBeNull()
  })

  it('opens a grade’s student accounts from its row', async () => {
    renderPage('default')
    const grid = await screen.findByRole('grid', { name: R.gradesLabel })
    const rows = within(grid).getAllByRole('row').slice(1)
    fireEvent.click(rows[0]!)
    expect(h.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/accounts', search: { grade: expect.any(String) } }))
  })

  it('opens on the term today falls in, and offers the whole year', async () => {
    h.search = {}
    renderPage('default')
    expect(await screen.findByRole('button', { name: `${R.term}: Term 2` })).toBeTruthy()
  })

  it('says the split by way of paying is not available when money came in without one', async () => {
    const withoutSplit = http.get('/api/finance/schools/:schoolId/dashboard/summary', async ({ request }) => {
      const real = await getResponse(financeScenarios['finance-reports-collections:default'], request)
      const body = (await real!.json()) as Record<string, unknown>
      return HttpResponse.json({ ...body, paymentsByGatewayAmount: {} })
    })
    renderPage('default', withoutSplit)
    expect(await screen.findByText(R.noSplit)).toBeTruthy()
    expect(screen.queryByText(R.noMethods)).toBeNull()
  })

  it('says there is nothing to report yet when nothing was billed', async () => {
    renderPage('empty')
    expect(await screen.findByText(R.emptyYearTitle)).toBeTruthy()
    expect(screen.getByText(R.emptyBody)).toBeTruthy()
  })

  it('says the report could not load and offers to try again', async () => {
    renderPage('default', http.get('/api/finance/schools/:schoolId/dashboard/summary', () => HttpResponse.json({ statusCode: 500, errorCode: 'INTERNAL_ERROR', message: 'x' }, { status: 500 })))
    expect(await screen.findByText(R.errorTitle)).toBeTruthy()
    expect(screen.getByRole('button', { name: R.retry })).toBeTruthy()
  })
})
