/** CAL-12: the PABSON template makes month-aligned terms and says so in one toast. */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { bsToGregorian, getBsMonthDays, gregorianToBs } from '@aibrains/shared-types'
import { initI18n } from '@edforge/i18n'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }))
vi.mock('sonner', () => ({ toast }))
vi.mock('@edforge/abac', () => ({ usePermission: () => true }))
const tenant = vi.hoisted(() => ({ archetype: 'PABSON' as string | null }))
vi.mock('@/lib/shell-context', () => ({ useTenant: () => tenant }))
vi.mock('@/services/tenant.service', () => ({ tenantService: { getGradingPeriods: vi.fn().mockResolvedValue([]) } }))
const calendar = vi.hoisted(() => ({ createAcademicSession: vi.fn() }))
vi.mock('@/services/calendar.service', () => calendar)
vi.mock('@/hooks/useCalendar', () => ({
  calendarKeys: { sessions: (id: string) => ['calendar', 'sessions', id], dates: (id: string) => ['calendar', 'dates', id] },
  useCreateAcademicSession: () => ({ mutate: vi.fn(), isPending: false }),
}))

vi.mock('@/components/settings/academic-setup/UnpairedGradingPeriods', () => ({ UnpairedGradingPeriods: () => null }))
vi.mock('@/components/settings/academic-setup/TermActions', () => ({ TermActions: () => null }))

import { TermsStep } from '../TermsStep'

const YEAR = { id: 'y1', name: '2082', startDate: bsToGregorian(2082, 1, 1), endDate: bsToGregorian(2082, 12, getBsMonthDays(2082, 12)) }

function renderStep(isNepal = false) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <TermsStep schoolId="school-1" activeYear={YEAR} sessions={[]} isNepal={isNepal} calendarSystem="bikram_sambat" />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  tenant.archetype = 'PABSON'
  calendar.createAcademicSession.mockResolvedValue({})
})

describe('PABSON term template', () => {
  it('creates four terms on BS month boundaries and shows one toast', async () => {
    renderStep()
    fireEvent.click(await screen.findByRole('button', { name: 'Apply template' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1))
    expect(toast.success).toHaveBeenCalledWith('PABSON template applied: 4 terms created')
    const sent = calendar.createAcademicSession.mock.calls.map(([, dto]) => dto)
    expect(sent.map((d) => d.sessionName)).toEqual([
      'First Term (Baishakh–Ashadh)',
      'Second Term (Shrawan–Ashwin)',
      'Third Term (Kartik–Poush)',
      'Fourth Term (Magh–Chaitra)',
    ])
    expect(sent.map((d) => gregorianToBs(d.beginDate).month)).toEqual([1, 4, 7, 10])
    expect(sent.map((d) => gregorianToBs(d.beginDate).day)).toEqual([1, 1, 1, 1])
  })

  it('is not offered to a GENERIC tenant', async () => {
    tenant.archetype = 'GENERIC'
    renderStep(true)
    await screen.findAllByText(/Sessions/)
    expect(screen.queryByRole('button', { name: 'Apply template' })).not.toBeInTheDocument()
  })
})
