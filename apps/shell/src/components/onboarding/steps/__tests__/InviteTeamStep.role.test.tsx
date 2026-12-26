/** The role chosen for each person reaches the create-user request in the server's words. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

const apiPost = vi.fn().mockResolvedValue({ userId: 'u', globalRole: 'TenantUser' })
vi.mock('../../../../lib/api', () => ({
  apiGet: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
  apiPost: (...a: unknown[]) => apiPost(...a),
}))

import { InviteTeamStep } from '../InviteTeamStep'

const person = (email: string, globalRole: string) => ({ email, firstName: 'Sam', lastName: 'Lee', globalRole })

describe('InviteTeamStep role', () => {
  afterEach(() => cleanup())

  it('sends TenantAdmin for Admin and TenantUser for Staff', async () => {
    const onNext = vi.fn()
    const invitees = [person('admin@example.test', 'TenantAdmin'), person('staff@example.test', 'StandardUser')]
    render(<InviteTeamStep data={{ invitees }} setData={() => undefined} onNext={onNext} onBack={() => undefined} />)

    fireEvent.click(screen.getByRole('button', { name: /Send 2 Invites/ }))
    await waitFor(() => expect(onNext).toHaveBeenCalled())

    expect(apiPost.mock.calls.map(([url, body]) => [url, body.email, body.globalRole])).toEqual([
      ['/users', 'admin@example.test', 'TenantAdmin'],
      ['/users', 'staff@example.test', 'TenantUser'],
    ])
  })
})
