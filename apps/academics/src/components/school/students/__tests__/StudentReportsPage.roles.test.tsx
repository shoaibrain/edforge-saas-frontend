/// <reference types="@testing-library/jest-dom" />
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { ABACContext } from '@edforge/abac'
import { userAs } from '../../../../routes/exams/__tests__/exams-fixtures'
import { StudentReportsRoute } from '../StudentReportsRoute'

vi.mock('../../../../hooks/useTermLine', () => ({ useTermLine: () => 'Winter term' }))
vi.mock('@tanstack/react-router', () => ({ Link: () => null, useNavigate: () => vi.fn(), useSearch: () => ({}), useParams: () => ({}) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
const apiGet = vi.hoisted(() => vi.fn(async () => ({ items: [], hasMore: false })))
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet, apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'PABSON' }) }))

const TITLE = 'Only the principal and school admin download student reports'

describe('Student reports by role', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it.each(['VicePrincipal', 'Teacher', 'Accountant', 'Staff', 'Counselor', 'Nurse'])('refuses a %s and reads nothing', (role) => {
    apiGet.mockClear()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ABACContext.Provider value={{ user: userAs(role), activeSchoolId: 'school-1', permissionsBySchool: {} }}>
          <StudentReportsRoute />
        </ABACContext.Provider>
      </QueryClientProvider>,
    )
    expect(screen.getByRole('heading', { name: TITLE })).toBeInTheDocument()
    expect(apiGet).not.toHaveBeenCalled()
  })

  it.each([['Principal', 'TenantUser'], ['Teacher', 'TenantAdmin']])('opens for the principal and the school admin (%s, %s)', (role, globalRole) => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ABACContext.Provider value={{ user: userAs(role, globalRole), activeSchoolId: 'school-1', permissionsBySchool: {} }}>
          <StudentReportsRoute />
        </ABACContext.Provider>
      </QueryClientProvider>,
    )
    expect(screen.queryByRole('heading', { name: TITLE })).toBeNull()
  })
})
