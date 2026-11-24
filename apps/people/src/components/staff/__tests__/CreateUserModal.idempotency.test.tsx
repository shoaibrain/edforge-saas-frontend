/**
 * One Idempotency-Key per submission: pressing Create again after a lost
 * answer resends the same key, so the server replays the first answer instead
 * of inviting the person twice. A changed form gets a new key.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const createUser = vi.fn()
vi.mock('../../../services/people.service', () => ({
  peopleService: { createUser: (...a: unknown[]) => createUser(...a) },
  parseApiError: (err: unknown) => ({ message: err instanceof Error ? err.message : 'failed' }),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

import { CreateUserModal } from '../CreateUserModal'

function renderModal() {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <CreateUserModal open onClose={() => undefined} />
    </QueryClientProvider>,
  )
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label, { exact: false }), { target: { value } })
}

const keyOf = (call: unknown[]) => (call[1] as { idempotencyKey: string }).idempotencyKey

describe('CreateUserModal idempotency', () => {
  beforeEach(() => {
    createUser.mockReset()
  })
  afterEach(() => cleanup())

  it('reuses the key when Create is pressed again after a lost answer, and starts a new one for a changed form', async () => {
    createUser.mockImplementation(() => Promise.reject(new Error('Network Error')))
    renderModal()
    fill('fields.emailAddress', 'new.person@example.test')
    fill('fields.firstName', 'New')
    fill('fields.lastName', 'Person')

    fireEvent.click(screen.getByRole('button', { name: /quickAdd.createUser/ }))
    await waitFor(() => expect(createUser).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByRole('button', { name: /quickAdd.createUser/ }))
    await waitFor(() => expect(createUser).toHaveBeenCalledTimes(2))
    expect(keyOf(createUser.mock.calls[1])).toBe(keyOf(createUser.mock.calls[0]))

    fill('fields.lastName', 'Persona')
    fireEvent.click(screen.getByRole('button', { name: /quickAdd.createUser/ }))
    await waitFor(() => expect(createUser).toHaveBeenCalledTimes(3))
    expect(keyOf(createUser.mock.calls[2])).not.toBe(keyOf(createUser.mock.calls[0]))
  })
})
