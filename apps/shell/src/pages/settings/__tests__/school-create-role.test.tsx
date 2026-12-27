/// <reference types="@testing-library/jest-dom" />
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import SchoolCreatePage from '../school-create'

const user = vi.hoisted(() => ({ globalRole: 'TenantUser', assignments: {} as Record<string, string> }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => ({}) }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (select: (s: { user: typeof user }) => unknown) => select({ user }) }))
vi.mock('@/components/settings/school-wizard', () => ({ SchoolWizard: () => <div>school-form</div> }))

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SchoolCreatePage />
    </QueryClientProvider>,
  )

describe('New school by role', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it.each(['Principal', 'VicePrincipal', 'Teacher', 'Accountant', 'Staff', 'Counselor', 'Nurse', 'Parent', 'Student'])('refuses a %s', (role) => {
    user.globalRole = 'TenantUser'
    user.assignments = { 'school-1': role }
    show()
    expect(screen.getByRole('heading', { name: 'Only the school admin adds a school' })).toBeInTheDocument()
    expect(screen.queryByText('school-form')).toBeNull()
  })

  it('opens for the school admin', () => {
    user.globalRole = 'TenantAdmin'
    show()
    expect(screen.getByText('school-form')).toBeInTheDocument()
  })
})
