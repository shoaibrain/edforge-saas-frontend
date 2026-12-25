import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

const get = vi.fn()
const save = vi.fn()
vi.mock('@/services/access-choices.service', () => ({ getAccessChoices: (...a: unknown[]) => get(...a), saveAccessChoices: (...a: unknown[]) => save(...a) }))
vi.mock('@/services/users.service', () => ({ listUsers: async ({ role }: { role?: string }) => ({ items: role === 'Principal' ? [{ firstName: 'Margaret', lastName: 'Whitfield' }] : [] }) }))
vi.mock('@/lib/shell-context', () => ({ useShell: () => ({ activeSchool: { name: 'Alder Ridge School' }, activeSchoolId: 's' }) }))
vi.mock('../phone/shared', () => ({ useSetupBack: () => ({ label: 'Settings', onBack: () => {} }) }))

import { WhoCanContent } from '../who-can'

const data = { schoolId: 's', version: 1, questions: [{ question: 'results', choices: ['adminsOnly', 'principal', 'vicePrincipal'], default: 'vicePrincipal', answer: null }] }
const show = (canChange: boolean) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <WhoCanContent schoolId="s" canChange={canChange} />
    </QueryClientProvider>,
  )

describe('Who can do what page', () => {
  beforeAll(async () => {
    await initI18n({ lng: 'en' })
  })
  beforeEach(() => {
    get.mockResolvedValue(data)
    save.mockResolvedValue({ ...data, version: 2 })
  })

  it('an admin picks another choice, sees who loses the job and saves only that', async () => {
    const user = userEvent.setup()
    show(true)
    await user.click(await screen.findByRole('button', { name: 'admins, the principal or the vice principal' }))
    await user.click(screen.getByRole('menuitem', { name: 'admins only' }))
    expect(screen.getByText(/Margaret Whitfield will no longer publish exam results/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(save).toHaveBeenCalledWith('s', 1, { results: 'adminsOnly' })
  })

  it('the principal reads it', async () => {
    show(false)
    expect(await screen.findByText('An organization admin changes these.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /admins/ })).not.toBeInTheDocument()
  })
})
