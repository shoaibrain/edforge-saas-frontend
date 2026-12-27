import { act, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { approvalsInbox } from '../../../../../../../../test-utils/fixtures/sample-school/waiting'

const sent = vi.hoisted(() => [] as { path: string; body: unknown }[])
const inbox = vi.hoisted(() => ({ read: {} as Record<string, unknown>, student: {} as Record<string, unknown> }))
const server = vi.hoisted(() => ({ down: false }))
vi.mock('@edforge/api-client', async (orig) => ({
  ...(await orig<object>()),
  apiPatch: async (path: string, body: unknown) => {
    if (server.down) throw new TypeError('Failed to fetch')
    sent.push({ path, body })
  },
  apiPost: async (path: string, body: unknown) => void sent.push({ path, body }),
}))
vi.mock('@edforge/api-client/hooks', async (orig) => ({ ...(await orig<object>()), useApprovalsInbox: () => inbox.read, useStudentRecord: () => inbox.student }))

import { ApprovalsPanel } from '../ApprovalsPanel'
import { UNDO_MS, resetDecisionsForTests } from '../decisions'

const draw = (money = true) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ApprovalsPanel open onClose={() => {}} schoolId="s" asOf="10:48 AM" today="2027-02-10" money={money} href={(to) => `/${to}`} formatMoney={(n) => `$${n}`} />
    </QueryClientProvider>,
  )

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  inbox.read = { state: 'ready', data: approvalsInbox('principal', 'leader'), refetch: () => {} }
  inbox.student = { state: 'ready', data: { firstName: 'Alexandra', lastName: 'Kowalski' } }
})
afterEach(() => {
  vi.useRealTimers()
  resetDecisionsForTests()
  sent.length = 0
  server.down = false
  localStorage.clear()
})

describe('ApprovalsPanel', () => {
  it('holds an approval for Undo, then sends it', async () => {
    draw()
    expect(screen.getByRole('heading', { name: '12 decisions wait for you' })).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: /^Approve \d+ day/ })[0])
    expect(screen.getByRole('heading', { name: '11 decisions wait for you' })).toBeInTheDocument()
    expect(sent).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(screen.getByRole('heading', { name: '12 decisions wait for you' })).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(UNDO_MS + 100))
    expect(sent).toHaveLength(0)

    fireEvent.click(screen.getAllByRole('button', { name: /^Approve \d+ day/ })[0])
    await act(() => vi.advanceTimersByTimeAsync(UNDO_MS + 100))
    expect(sent).toHaveLength(1)
    expect(sent[0].path).toMatch(/^\/staff\/.+\/leave\/.+\/approve$/)
  })

  it('won’t send a decline without a note', async () => {
    draw()
    fireEvent.click(screen.getAllByRole('button', { name: 'Decline' })[0])
    const send = screen.getByRole('button', { name: 'Decline with this note' })
    expect(send).toBeDisabled()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'No cover those mornings.' } })
    fireEvent.click(send)
    await act(() => vi.advanceTimersByTimeAsync(UNDO_MS + 100))
    expect(Object.values(sent[0].body as Record<string, unknown>)).toContain('No cover those mornings.')
  })

  it('offers no decision on money until the student is named', () => {
    inbox.student = { state: 'loading', data: undefined }
    draw()
    expect(screen.queryByRole('button', { name: /refund|plan/i })).not.toBeInTheDocument()
    expect(screen.getAllByText('Reading the student…').length).toBeGreaterThan(0)
  })

  it('draws no money group for someone who doesn’t see money', () => {
    draw(false)
    expect(screen.queryByRole('heading', { name: 'Money' })).not.toBeInTheDocument()
  })

  it('shows a kind it couldn’t read as a row to try again, never a zero', () => {
    inbox.read = { state: 'ready', data: { ...approvalsInbox('vice-principal', 'leader'), unavailable: ['finance'] }, refetch: () => {} }
    draw()
    expect(screen.getByText('Couldn’t check payment plans and refunds just now.')).toBeInTheDocument()
    expect(screen.getByText('Payment plans and refunds aren’t counted until they load')).toBeInTheDocument()
  })

  it('does not say nothing waits from an answer it couldn’t read again', () => {
    inbox.read = { state: 'ready', stale: true, data: { ...approvalsInbox('principal', 'leader'), items: [] }, refetch: () => {} }
    draw()
    expect(screen.queryByText(/Nothing waits/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('says nothing waits in one line', () => {
    inbox.read = { state: 'ready', data: { ...approvalsInbox('principal', 'leader'), items: [], total: 0 }, refetch: () => {} }
    draw()
    expect(screen.getByText('Nothing waits for you. Leave, money and results show up here when someone asks.')).toBeInTheDocument()
  })

  it('never says approved, or counts it off, while the send is failing', async () => {
    server.down = true
    draw()
    fireEvent.click(screen.getAllByRole('button', { name: /^Approve \d+ day/ })[0])
    await act(() => vi.advanceTimersByTimeAsync(UNDO_MS + 100))
    expect(screen.getByText(/Approved on this device · not sent yet/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '12 decisions wait for you' })).toBeInTheDocument()
  })

  it('claims no zero while a group is unread', () => {
    inbox.read = { state: 'ready', data: { items: [], unavailable: ['staff_leave', 'finance'] }, refetch: () => {} }
    draw()
    expect(screen.getByRole('heading', { name: 'Decisions' })).toBeInTheDocument()
    expect(screen.queryByText(/Nothing waits/)).not.toBeInTheDocument()
  })

  it('says it is offline, not loading, when nothing was ever read', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    inbox.read = { state: 'loading', data: undefined, refetch: () => {} }
    draw()
    expect(screen.getByText(/No internet. What waits for you/)).toBeInTheDocument()
    expect(screen.queryByText('Loading what waits for you…')).not.toBeInTheDocument()
    vi.restoreAllMocks()
  })
})
