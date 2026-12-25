/** Someone else collects (parent): the list, a new person with a photo, and the send that changes this afternoon. */
import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

const SCHOOL = 'school-hill'
const m = vi.hoisted(() => ({ bus: {} as Record<string, unknown>, apiGet: vi.fn(), apiPost: vi.fn(), apiDelete: vi.fn(), on: true }))
vi.mock('../../../lib/shell-context', async (orig) => ({ ...(await orig<object>()), useSettings: () => ({ timezone: 'UTC' }) }))
vi.mock('@tanstack/react-router', async (orig) => ({ ...(await orig<Record<string, unknown>>()), Navigate: ({ to }: { to: string }) => <p>went to {to}</p>, useParams: () => ({ studentId: 'k-ethan' }), useNavigate: () => vi.fn() }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (select: (s: unknown) => unknown) => select({ activeSchoolId: SCHOOL }) }))
vi.mock('../../../hooks/useParentChildren', () => ({ useParentChildren: () => ({ isParent: true, isLoading: false, children: [{ studentId: 'k-ethan', firstName: 'Ethan' }] }) }))
vi.mock('../../../lib/api', () => ({ apiGet: m.apiGet, apiPost: m.apiPost, apiDelete: m.apiDelete }))
vi.mock('@edforge/api-client/hooks', () => ({ useStudentBus: () => m.bus }))
vi.mock('@edforge/abac', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAcadFlag: () => m.on }))
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useFeatureSwitches: () => ({ status: 'ready', isOn: () => m.on }) }))

import CollectPage from '../CollectPage'

const today = new Date().toISOString().slice(0, 10)
const bus = (over: Record<string, unknown> = {}) => ({ state: 'ready', data: { bus: { dropStopId: 'mp', stops: [{ stopId: 'mp', name: 'Cedar' }], ...over } } })
const MAYA = { collectorId: 'c-maya', name: 'Maya Carter', relationship: 'Aunt', kind: 'standing', status: 'active' }

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <CollectPage />
    </QueryClientProvider>,
  )
}

beforeAll(() => initI18n('en'))
beforeEach(() => {
  m.on = true
  m.bus = bus()
  m.apiGet.mockReset().mockResolvedValue({ items: [MAYA, { ...MAYA, collectorId: 'c-wait', name: 'Not Yet', status: 'awaitingAcceptance' }] })
  m.apiPost.mockReset().mockResolvedValue({ changeId: 'ch1' })
  m.apiDelete.mockReset().mockResolvedValue(undefined)
})

describe('CollectPage', () => {
  it('goes home when the switches are off', () => {
    m.on = false
    renderPage()
    expect(screen.getByText('went to /home')).toBeInTheDocument()
  })

  it('sends someone on the list for this afternoon only', async () => {
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /Maya Carter/ }))
    expect(screen.queryByRole('button', { name: /Not Yet/ })).toBeNull()
    expect(screen.getByRole('heading', { name: 'What the helper sees at Cedar' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Maya Carter collects Ethan today' }))
    await waitFor(() => expect(m.apiPost).toHaveBeenCalledTimes(1))
    expect(m.apiPost.mock.calls[0]![1]).toMatchObject({ schoolId: SCHOOL, kind: 'otherCollector', collectorId: 'c-maya', directions: ['from_school'], dates: [today] })
  })

  it('keeps the same key when a lost send is tried again', async () => {
    m.apiPost.mockRejectedValueOnce(new Error('offline'))
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /Maya Carter/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Maya Carter collects Ethan today' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Ethan is handed over as usual')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(m.apiPost).toHaveBeenCalledTimes(2))
    expect(m.apiPost.mock.calls[1]![1].mutationId).toBe(m.apiPost.mock.calls[0]![1].mutationId)
  })

  it('will not send a new person without a photo', async () => {
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /New person/ }))
    await userEvent.type(screen.getByLabelText('Name'), 'Sam Lee')
    await userEvent.type(screen.getByLabelText('Who they are to Ethan'), 'Neighbor')
    expect(screen.getByRole('button', { name: 'Sam Lee collects Ethan today' })).toBeDisabled()
  })

  it('shows who was chosen and cancels it', async () => {
    m.bus = bus({ otherCollector: [{ changeId: 'ch9', date: today, collectorId: 'c-maya', name: 'Maya Carter' }] })
    renderPage()
    expect(await screen.findByText('Maya Carter collects Ethan today.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel, Ethan rides as usual' }))
    await waitFor(() => expect(m.apiDelete).toHaveBeenCalledWith(expect.stringContaining('/plan-changes/ch9?schoolId='), expect.anything()))
  })
})
