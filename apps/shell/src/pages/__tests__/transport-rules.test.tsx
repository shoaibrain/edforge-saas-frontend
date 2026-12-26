import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { PERSONAS, SCHOOLS } from '@/test/personas'
import { useAppStore } from '@/stores/app.store'
import { useAuthStore } from '@/stores/auth.store'
import TransportRulesPage from '../TransportRulesPage'

const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPatch: vi.fn() }))
const handovers = vi.hoisted(() => ({ on: true }))
const rules = vi.hoisted(() => ({ on: true }))
vi.mock('@edforge/api-client/features', async (original) => ({ ...(await original<object>()), useFeatureSwitches: () => ({ status: 'ready' }) }))
vi.mock('@tanstack/react-router', async (original) => ({ ...(await original<object>()), Navigate: ({ to }: { to: string }) => <p>went to {to}</p> }))
vi.mock('@edforge/api-client', async (original) => ({ ...(await original<object>()), ...api }))
vi.mock('@edforge/abac', async (original) => ({ ...(await original<object>()), useAcadFlag: (flag: string) => (flag === 'acadTransportRules' ? rules.on : handovers.on) }))
vi.mock('@/hooks/useSchoolChoices', () => ({ useSchoolChoices: () => ({ activeSchool: { name: 'Alder Ridge School' }, schools: [], isLoading: false }) }))
vi.mock('@/components/scheduling/useSchoolGradeChips', () => ({ useSchoolGradeChips: () => ({ grades: [{ code: '6', label: 'Grade 6' }] }) }))

const RULES = {
  busAideRequired: true, womanAideWhereGirlsRide: null, emptyBusCheckRequired: null, stopWaitMinutes: 2,
  walkHomeFromGrade: '6', noCollectPlace: null, missingToPrincipalMinutes: null, afternoonChangeCutoff: null,
  requiredPapers: null, paperReminderDays: null, nonStaffCrewTripLogin: null,
}

const show = (user: (typeof PERSONAS)[keyof typeof PERSONAS]) => {
  useAuthStore.setState({ user })
  useAppStore.setState({ activeSchoolId: SCHOOLS.scoggins.id })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TransportRulesPage />
    </QueryClientProvider>,
  )
}

describe('transport rules', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    handovers.on = true
    rules.on = true
    api.apiGet.mockReset().mockResolvedValue({ schoolId: SCHOOLS.scoggins.id, rules: RULES })
    api.apiPatch.mockReset().mockResolvedValue({ schoolId: SCHOOLS.scoggins.id, rules: { ...RULES, stopWaitMinutes: 3 } })
  })

  it('an admin changes one rule and only it is sent', async () => {
    show(PERSONAS.orgAdmin)
    fireEvent.click(await screen.findByRole('button', { name: '2 minutes' }))
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '3' } })
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Save 1 change' }))
    await waitFor(() => expect(api.apiPatch).toHaveBeenCalledWith('/academics/transport/rules', { schoolId: SCHOOLS.scoggins.id, rules: { stopWaitMinutes: 3 } }))
  })

  it('a rule never set reads "not set", and the walk-home rule needs handover recording', async () => {
    handovers.on = false
    show(PERSONAS.principal)
    expect((await screen.findAllByText('not set')).length).toBeGreaterThan(3)
    expect(screen.queryByText(/may walk home/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '2 minutes' })).not.toBeInTheDocument()
    expect(screen.getByText('An organization admin changes these rules.')).toBeInTheDocument()
  })

  it('switched off, a typed address goes to Settings and nothing is read', () => {
    rules.on = false
    show(PERSONAS.orgAdmin)
    expect(screen.getByText('went to /settings')).toBeInTheDocument()
    expect(api.apiGet).not.toHaveBeenCalled()
  })

  it('a teacher does not open it, and nothing is read', () => {
    show(PERSONAS.teacher)
    expect(screen.getByText('Transport rules are set by the school’s leaders')).toBeInTheDocument()
    expect(api.apiGet).not.toHaveBeenCalled()
  })
})
