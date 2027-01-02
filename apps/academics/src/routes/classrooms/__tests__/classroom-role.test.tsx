/// <reference types="@testing-library/jest-dom" />
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { ABACContext } from '@edforge/abac'
import { userAs } from '../../exams/__tests__/exams-fixtures'
import { ClassroomDetailPage } from '../$sectionId'

vi.mock('@tanstack/react-router', () => ({ useParams: () => ({ sectionId: 's1' }), useNavigate: () => vi.fn(), useSearch: () => ({}) }))
vi.mock('../../../hooks/useTermLine', () => ({ useTermLine: () => 'Winter term' }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
const apiGet = vi.hoisted(() => vi.fn(async () => ({ items: [] })))
vi.mock('../../../lib/api', () => ({ api: {}, apiGet, apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

const show = (role: string, globalRole?: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user: userAs(role, globalRole), activeSchoolId: 'school-1' }}>
        <ClassroomDetailPage />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )

const TITLE = 'Classes are for teaching staff'

describe('A class page by role', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it.each(['Accountant', 'Nurse'])('refuses a %s and reads nothing', (role) => {
    apiGet.mockClear()
    show(role)
    expect(screen.getByRole('heading', { name: TITLE })).toBeInTheDocument()
    expect(apiGet).not.toHaveBeenCalled()
  })

  it.each([['Principal', 'TenantUser'], ['VicePrincipal', 'TenantUser'], ['Teacher', 'TenantUser'], ['Staff', 'TenantUser'], ['Counselor', 'TenantUser'], ['Teacher', 'TenantAdmin']])('opens the class page for a %s (%s)', async (role, globalRole) => {
    show(role, globalRole)
    expect(screen.queryByRole('heading', { name: TITLE })).toBeNull()
    expect(await screen.findByText('Back to Classrooms')).toBeInTheDocument()
  })
})
