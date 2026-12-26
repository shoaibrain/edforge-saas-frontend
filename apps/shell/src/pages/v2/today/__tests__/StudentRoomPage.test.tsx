import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StudentRoom } from '@edforge/api-client/hooks'

const state = vi.hoisted(() => ({ read: {} as Record<string, unknown>, sample: false, asked: vi.fn() }))

vi.mock('@edforge/i18n', async () => {
  const portal = (await import('../../../../../../../packages/i18n/src/locales/en/portal.json')).default
  const t = (key: string, values: Record<string, string> = {}) =>
    String(key.split('.').reduce<unknown>((at, part) => (at as Record<string, unknown>)?.[part], portal)).replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name] ?? '')
  return { useTranslation: () => ({ t }) }
})
vi.mock('../../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver', calendarSystem: 'gregorian' }) }))
vi.mock('@edforge/abac', () => ({ isSampleCapture: () => state.sample }))
vi.mock('@edforge/config/dock-place', () => ({ useFramePage: () => undefined }))
vi.mock('../../../../stores/auth.store', () => ({ useAuthStore: (pick: (s: unknown) => unknown) => pick({ user: {} }) }))
vi.mock('../../../../hooks/useStudentIdentity', () => ({
  useStudentIdentity: () => ({ studentId: 'me', studentProfile: { firstName: 'Ava' }, isLoading: false, error: null, refetch: vi.fn() }),
}))
vi.mock('../../PageTitle', () => ({ PageTitle: ({ title, line }: { title: string; line?: string }) => <header><h1>{title}</h1><p>{line}</p></header> }))
vi.mock('../useMyRoom', () => ({ useMyRoom: () => state.read, useAskForPass: () => ({ mutate: state.asked, isPending: false, isError: false }) }))

import { StudentRoomPage } from '../StudentRoomPage'

const ROOM: StudentRoom = {
  room: { residenceName: "Girls' residence", roomName: 'G-12', bed: '1', roommates: [{ firstName: 'Mia', bed: '2' }, { firstName: 'Zoe', bed: '3' }] },
  passes: [],
}
const read = (data: StudentRoom) => ({ data, isError: false, isPending: false, refetch: vi.fn() })
const draw = () => render(<StudentRoomPage schoolId="school-1" />)

describe('a student’s own room', () => {
  beforeEach(() => { state.read = read(ROOM); state.sample = false; state.asked.mockReset() })

  it('shows the room, the bed and the roommates’ first names', () => {
    draw()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Room G-12')
    expect(screen.getByRole('heading', { name: 'Bed 1, with Mia and Zoe.' })).toBeTruthy()
    expect(screen.getByText('Ask to go home')).toBeTruthy()
  })

  it('draws nothing that has no read, outside the sample school', () => {
    draw()
    expect(screen.queryByText('I feel unwell')).toBeNull()
    expect(screen.queryByText('Tonight')).toBeNull()
  })

  it('says who a waiting pass is with, in place of asking again', () => {
    state.read = read({ ...ROOM, passes: [{ leaveId: 'p', status: 'requested', familyAgreement: 'waiting', reason: 'Home', expectedOut: '2027-02-23T21:00:00Z', expectedReturn: '2027-02-25T23:00:00Z' }] })
    draw()
    expect(screen.getByText('Waiting for a parent or guardian, then the residence head')).toBeTruthy()
    expect(screen.queryByText('Ask to go home')).toBeNull()
  })

  it('says a student without a bed goes home', () => {
    state.read = read({ room: null, passes: [] })
    draw()
    expect(screen.getByText('You go home after school')).toBeTruthy()
  })

  it('will not send until the days, times and reason are filled', () => {
    draw()
    fireEvent.click(screen.getByText('Ask to go home'))
    const send = screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement
    expect(send.disabled).toBe(true)
    fireEvent.click(send)
    expect(state.asked).not.toHaveBeenCalled()
  })

  it('sends one request for a double press', () => {
    draw()
    fireEvent.click(screen.getByText('Ask to go home'))
    fireEvent.change(screen.getByLabelText('Why'), { target: { value: 'Family visit' } })
    for (const [label, value] of [['Leave on', '2099-02-12'], ['Leave at', '16:00'], ['Back on', '2099-02-14'], ['Back at', '18:00']] as const) fireEvent.change(screen.getByLabelText(label), { target: { value } })
    const send = screen.getByRole('button', { name: 'Send' })
    fireEvent.click(send)
    fireEvent.click(send)
    expect(state.asked.mock.calls.length).toBe(1)
  })
})
