import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { FamilyResidentialPass, StudentRoom } from '@edforge/api-client/hooks'

const state = vi.hoisted(() => ({
  read: { data: undefined as unknown, isPending: false, isError: false, error: null as unknown, refetch: vi.fn() },
  send: vi.fn(),
  close: vi.fn(),
}))
vi.mock('@edforge/i18n', async () => {
  const portal = (await import('../../../../../../../packages/i18n/src/locales/en/portal.json')).default
  const t = (key: string, values: Record<string, unknown> = {}) => {
    const path = typeof values.count === 'number' ? `${key}_${values.count === 1 ? 'one' : 'other'}` : key
    return String(path.split('.').reduce<unknown>((at, part) => (at as Record<string, unknown>)?.[part], portal)).replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(values[name] ?? ''))
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en-US' } }) }
})
vi.mock('../../leave/useChildPasses', () => ({
  useChildPasses: () => state.read,
  useAnswerChildPass: () => ({ mutateAsync: state.send, isPending: false }),
  useCloseChildPass: () => ({ mutateAsync: state.close, isPending: false }),
}))
vi.mock('../../today/useParentToday', () => ({
  useMyChildren: () => ({ children: [{ studentId: 'a', firstName: 'Katherine', lastName: 'Miller' }], isLoading: false, error: null, refetch: () => {} }),
}))
vi.mock('../../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver' }) }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (pick: (s: unknown) => unknown) => pick({ activeSchoolId: 's1' }) }))
vi.mock('@edforge/config/dock-place', () => ({ useDockPlace: () => {}, useFramePage: () => {} }))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))

import ChildResidence from '../ChildResidence'

const ASK: FamilyResidentialPass = { leaveId: 'p', status: 'requested', familyAgreement: 'waiting', reason: 'I want to see Grandma.', expectedOut: '2027-02-23T23:00:00Z', expectedReturn: '2027-02-25T15:00:00Z' }
const read = (passes: FamilyResidentialPass[]): StudentRoom => ({ room: { residenceName: 'Girls’ residence', roomName: 'G-12', bed: '1', roommates: [] }, passes })
const show = (passes: FamilyResidentialPass[]) => {
  state.read = { ...state.read, data: read(passes), isError: false, error: null }
  return render(<ChildResidence childId="a" />)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-02-10T16:00:00Z') })
  state.send.mockReset().mockResolvedValue({})
  state.close.mockReset().mockResolvedValue({})
})
afterEach(() => { vi.useRealTimers() })

describe('a parent and a child’s ask to go home', () => {
  it('opens the ask with its times and both answers', () => {
    show([ASK])
    expect(screen.getByText('Leaves Tuesday, Feb 23, 4 PM')).toBeInTheDocument()
    expect(screen.getByText('Home for 2 nights')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Agree' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Not this time' })).toBeEnabled()
  })

  it.each([['Agree', 'agree'], ['Not this time', 'decline']] as const)('sends %s once, with no second question', async (button, decision) => {
    show([ASK])
    await userEvent.click(screen.getByRole('button', { name: button }))
    await waitFor(() => expect(state.send).toHaveBeenCalledWith({ leaveId: 'p', decision }))
    expect(state.send).toHaveBeenCalledTimes(1)
  })

  it('keeps the ask open and says so when the answer doesn’t send', async () => {
    state.send.mockRejectedValue(new Error('down'))
    show([ASK])
    await userEvent.click(screen.getByRole('button', { name: 'Agree' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('still waiting for you')
  })

  it('shows no sheet once a parent has answered, and no name', () => {
    show([{ ...ASK, familyAgreement: 'agreed' }])
    expect(screen.queryByRole('button', { name: 'Agree' })).not.toBeInTheDocument()
    expect(screen.getByText('A parent agreed. The residence head decides next.')).toBeInTheDocument()
  })

  it('offers no Agree once the leaving time has passed, only closing the request', async () => {
    vi.setSystemTime(new Date('2027-02-24T00:00:00Z'))
    show([ASK])
    expect(screen.queryByRole('button', { name: 'Agree' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Close the request' }))
    await waitFor(() => expect(state.close).toHaveBeenCalledWith('p'))
    expect(state.send).not.toHaveBeenCalled()
  })

  it('draws the passed leaving time when the server refuses a late Agree', async () => {
    state.send.mockRejectedValue({ isAxiosError: true, response: { status: 409, data: { code: 'RESIDENTIAL_LEAVE_LAPSED' } } })
    show([ASK])
    await userEvent.click(screen.getByRole('button', { name: 'Agree' }))
    expect(await screen.findByRole('button', { name: 'Close the request' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Agree' })).not.toBeInTheDocument()
  })

  it('keeps Close when closing fails', async () => {
    vi.setSystemTime(new Date('2027-02-24T00:00:00Z'))
    state.close.mockRejectedValue(new Error('down'))
    show([ASK])
    await userEvent.click(screen.getByRole('button', { name: 'Close the request' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('still open')
    expect(screen.getByRole('button', { name: 'Close the request' })).toBeEnabled()
  })

  it.each(['RESIDENTIAL_LEAVE_NOT_WAITING', 'RESIDENTIAL_LEAVE_STATE'])('doesn’t call %s a failed send', async (code) => {
    state.send.mockRejectedValue({ isAxiosError: true, response: { status: 409, data: { code } } })
    show([ASK])
    await userEvent.click(screen.getByRole('button', { name: 'Agree' }))
    await waitFor(() => expect(state.send).toHaveBeenCalled())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says the answer wasn’t saved when the request changed and still waits', async () => {
    state.send.mockRejectedValue({ isAxiosError: true, response: { status: 409, data: { code: 'RESIDENTIAL_CHANGED' } } })
    show([ASK])
    await userEvent.click(screen.getByRole('button', { name: 'Agree' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('still waiting for you')
  })

  it('tells a refused guardian nothing about a request', () => {
    state.read = { ...state.read, data: undefined, isError: true, error: { isAxiosError: true, response: { status: 403, data: {} } } }
    render(<ChildResidence childId="a" />)
    expect(screen.queryByText(/go home/i)).not.toBeInTheDocument()
  })

  it('has no page for a child who isn’t theirs', () => {
    state.read = { ...state.read, data: read([ASK]), isError: false, error: null }
    render(<ChildResidence childId="other" />)
    expect(screen.queryByRole('button', { name: 'Agree' })).not.toBeInTheDocument()
  })
})
