/**
 * The frame every "This school" page shares (SS14): no school picked, no
 * access, a school that can't be read, and the loaded page.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initSchoolPagesI18n } from './school-pages-i18n'

const state = vi.hoisted(() => ({ schoolId: 'school-1' as string | null, view: true }))
vi.mock('@edforge/abac', () => ({ usePermission: () => state.view }))
vi.mock('@/stores/auth.store', () => ({
  useAuthStore: (s: (x: unknown) => unknown) => s({ user: { globalRole: 'TenantAdmin', tenantId: 'tenant-1' } }),
}))
vi.mock('@/lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchoolId: state.schoolId }) }))
const svc = vi.hoisted(() => ({ getSchool: vi.fn() }))
vi.mock('@/services/tenant.service', () => ({ tenantService: svc }))

import { SchoolPageFrame, useSchoolPage } from '../useSchoolPage'

function Page() {
  const page = useSchoolPage()
  return (
    <SchoolPageFrame page={page} title="School profile">
      {(school) => <p>{school.name}</p>}
    </SchoolPageFrame>
  )
}

function renderPage(cachedSchools?: object[]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  if (cachedSchools) qc.setQueryData(['schools', 'tenant-1'], cachedSchools)
  render(
    <QueryClientProvider client={qc}>
      <Page />
    </QueryClientProvider>,
  )
}

beforeAll(initSchoolPagesI18n)

beforeEach(() => {
  vi.clearAllMocks()
  state.schoolId = 'school-1'
  state.view = true
  svc.getSchool.mockResolvedValue({ id: 'school-1', name: 'Alder Ridge School' })
})

describe('School page frame', () => {
  it('asks for a school when none is picked', () => {
    state.schoolId = null
    renderPage()
    expect(screen.getByRole('heading', { name: 'School profile' })).toBeTruthy()
    expect(screen.getByText('Pick a school in the header to see its settings.')).toBeTruthy()
    expect(svc.getSchool).not.toHaveBeenCalled()
  })

  it('says there is no access and reads nothing', () => {
    state.view = false
    renderPage()
    expect(screen.getByText(/You don't have access to this school's settings/)).toBeTruthy()
    expect(svc.getSchool).not.toHaveBeenCalled()
  })

  it('shows the school once it is read', async () => {
    renderPage()
    expect(await screen.findByText('Alder Ridge School')).toBeTruthy()
    expect(svc.getSchool).toHaveBeenCalledWith('school-1')
  })

  it('starts from the school list without another read', () => {
    renderPage([{ id: 'school-1', name: 'Alder Ridge School' }])
    expect(screen.getByText('Alder Ridge School')).toBeTruthy()
    expect(svc.getSchool).not.toHaveBeenCalled()
  })

  it('says the school could not be found when the read fails', async () => {
    svc.getSchool.mockRejectedValue(new Error('404'))
    renderPage()
    expect(await screen.findByText(/This school couldn't be found/)).toBeTruthy()
  })
})
