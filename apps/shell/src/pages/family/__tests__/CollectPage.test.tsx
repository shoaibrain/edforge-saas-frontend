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
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (select: (s: unknown) => unknown) => select({ user: { name: 'Sarah Carter' } }) }))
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
    await userEvent.click(screen.getByRole('button', { name: 'Maya collects Ethan at Cedar today' }))
    await waitFor(() => expect(m.apiPost).toHaveBeenCalledTimes(1))
    expect(m.apiPost.mock.calls[0]![1]).toMatchObject({ schoolId: SCHOOL, kind: 'otherCollector', collectorId: 'c-maya', directions: ['from_school'], dates: [today] })
  })

  it('shows every parent who can still collect on the card, and never offers the asking parent', async () => {
    const parent = (collectorId: string, name: string, relationship: string) => ({ collectorId, name, relationship, kind: 'standing', source: 'guardian', status: 'active' })
    m.apiGet.mockResolvedValue({ items: [MAYA, parent('g-sarah', 'Sarah Carter', 'Mother'), parent('g-robert', 'Robert Carter', 'Father')] })
    m.bus = bus({ stops: [{ stopId: 'mp', name: 'Cedar', dropTime: '16:41' }], crew: { aideFirstName: 'Walter' } })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /Maya Carter/ }))
    expect(screen.queryByRole('button', { name: /Sarah Carter/ })).toBeNull()
    expect(screen.getByText('Afternoon bus · Cedar, about 4:41 PM')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'What Walter sees at Cedar' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Who can collect' })).toHaveTextContent(/Maya.*today.*Sarah.*Mother.*Robert.*Father/)
  })

  // The server leaves out a parent who may not collect or must not be contacted; one the office has to check is sent, marked.
  it('never puts a parent the office has to check on the card or among the choices', async () => {
    const parent = (collectorId: string, name: string, status: string) => ({ collectorId, name, relationship: 'Father', kind: 'standing', source: 'guardian', status })
    m.apiGet.mockResolvedValue({ items: [MAYA, parent('g-ray', 'Ray Carter', 'needsOfficeCheck'), parent('g-robert', 'Robert Carter', 'active')] })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /Maya Carter/ }))
    expect(screen.getByRole('list', { name: 'Who can collect' })).toHaveTextContent('Robert')
    expect(screen.queryByText(/Ray/)).toBeNull()
  })

  it('lists everyone the helper may hand the child to on the card, the chosen one first', async () => {
    const also = (collectorId: string, name: string, more: object) => ({ collectorId, name, relationship: 'Grandmother', kind: 'standing', status: 'active', ...more })
    m.apiGet.mockResolvedValue({ items: [also('linda', 'Linda Carter', {}), MAYA, also('later', 'Omar Reed', { kind: 'dated', validOn: ['2099-01-01'] })] })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /Maya Carter/ }))
    const card = screen.getByRole('list', { name: 'Who can collect' })
    expect(card).toHaveTextContent(/Maya.*today.*Linda.*Grandmother/)
    expect(card).not.toHaveTextContent('Omar')
  })

  it('keeps the same key when a lost send is tried again', async () => {
    m.apiPost.mockRejectedValueOnce(new Error('offline'))
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /Maya Carter/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Maya collects Ethan at Cedar today' }))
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
    expect(screen.getByRole('button', { name: 'Sam collects Ethan at Cedar today' })).toBeDisabled()
  })

  it('adds a corrected name or a retaken photo as a new entry, not the old one', async () => {
    let added = 0
    m.apiPost.mockReset().mockImplementation(async (url: string) => {
      if (url.includes('plan-changes')) throw new Error('offline')
      if (url.includes('photo-uploads')) return { photoUploadId: `up-${added}`, uploadUrl: 'https://upload.test' }
      return { collector: { collectorId: `c-${++added}` }, alreadyChosen: [] }
    })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /New person/ }))
    await userEvent.upload(document.querySelector('input[type=file]') as HTMLInputElement, new File(['x'], 'a.jpg', { type: 'image/jpeg' }))
    await userEvent.type(screen.getByLabelText('Name'), 'Sam Lee')
    await userEvent.type(screen.getByLabelText('Who they are to Ethan'), 'Neighbor')
    await userEvent.click(screen.getByRole('button', { name: 'Sam collects Ethan at Cedar today' }))
    await screen.findByRole('alert')
    await userEvent.type(screen.getByLabelText('Name'), 'son')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(added).toBe(2))
    const adds = m.apiPost.mock.calls.filter((c) => (c[1] as { name?: string }).name)
    expect(adds[1]![1]).toMatchObject({ name: 'Sam Leeson' })
    expect(adds[1]![1].idempotencyKey).not.toBe(adds[0]![1].idempotencyKey)
    const chosen = () => m.apiPost.mock.calls.filter((c) => String(c[0]).includes('plan-changes'))
    await waitFor(() => expect(chosen()).toHaveLength(2))
    expect(chosen()[1]![1].mutationId).not.toBe(chosen()[0]![1].mutationId)
    vi.unstubAllGlobals()
  })

  it('shows who was chosen and cancels it', async () => {
    m.bus = bus({ otherCollector: [{ changeId: 'ch9', date: today, collectorId: 'c-maya', name: 'Maya Carter' }] })
    renderPage()
    expect(await screen.findByText('Maya Carter collects Ethan today.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel, Ethan rides as usual' }))
    await waitFor(() => expect(m.apiDelete).toHaveBeenCalledWith(expect.stringContaining('/plan-changes/ch9?schoolId='), expect.anything()))
  })
})
