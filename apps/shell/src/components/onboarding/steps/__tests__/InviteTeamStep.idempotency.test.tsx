/**
 * Each invitee carries its own Idempotency-Key. Pressing Send again after a
 * later invitee failed replays the earlier ones under the same keys, so nobody
 * is invited twice.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

const createUser = vi.fn()
vi.mock('../../../../services/users.service', () => ({
  usersService: { createUser: (...a: unknown[]) => createUser(...a) },
}))

import { InviteTeamStep } from '../InviteTeamStep'

const invitees = [
  { email: 'one@example.test', firstName: 'One', lastName: 'A', globalRole: 'StandardUser' },
  { email: 'two@example.test', firstName: 'Two', lastName: 'B', globalRole: 'StandardUser' },
]

const keyOf = (call: unknown[]) => (call[1] as { idempotencyKey: string }).idempotencyKey
const emailOf = (call: unknown[]) => (call[0] as { email: string }).email

describe('InviteTeamStep idempotency', () => {
  beforeEach(() => {
    createUser.mockReset()
  })
  afterEach(() => cleanup())

  it('replays the invitees that went through under the same keys on a second press', async () => {
    const onNext = vi.fn()
    createUser
      .mockResolvedValueOnce({ userId: 'u1' })
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValue({ userId: 'ok' })
    render(<InviteTeamStep data={{ invitees }} setData={() => undefined} onNext={onNext} onBack={() => undefined} />)

    fireEvent.click(screen.getByRole('button', { name: /Send 2 Invites/ }))
    await waitFor(() => expect(createUser).toHaveBeenCalledTimes(2))
    await screen.findByText('Network Error')
    expect(onNext).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /Send 2 Invites/ }))
    await waitFor(() => expect(onNext).toHaveBeenCalled())

    const calls = createUser.mock.calls
    expect(calls.map(emailOf)).toEqual(['one@example.test', 'two@example.test', 'one@example.test', 'two@example.test'])
    expect(keyOf(calls[2])).toBe(keyOf(calls[0]))
    expect(keyOf(calls[3])).toBe(keyOf(calls[1]))
    expect(keyOf(calls[0])).not.toBe(keyOf(calls[1]))
  })

  it('starts a new key for an invitee the server refused', async () => {
    createUser.mockRejectedValueOnce(Object.assign(new Error('Bad request'), { response: { status: 400 } })).mockResolvedValue({ userId: 'ok' })
    render(<InviteTeamStep data={{ invitees: [invitees[0]] }} setData={() => undefined} onNext={() => undefined} onBack={() => undefined} />)

    fireEvent.click(screen.getByRole('button', { name: /Send 1 Invite/ }))
    await screen.findByText('Bad request')
    fireEvent.click(screen.getByRole('button', { name: /Send 1 Invite/ }))
    await waitFor(() => expect(createUser).toHaveBeenCalledTimes(2))
    expect(keyOf(createUser.mock.calls[1])).not.toBe(keyOf(createUser.mock.calls[0]))
  })
})
