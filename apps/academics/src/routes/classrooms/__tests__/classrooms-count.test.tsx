/**
 * T-11: the Classrooms tab counts the classrooms the tab lists. For a teacher
 * the server's total is the count of their classrooms on the page it read, so
 * a one-row page answered 0 while two were listed. Mocked at the API boundary.
 */
import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// The tab strip stays on the gradebook and policies pages; Classes itself has none.
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => ({ tab: 'policies' }) }))
vi.mock('../../../components/school/policies/PoliciesTab', () => ({ PoliciesTab: () => <div /> }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/abac', () => ({ usePersonas: () => ['admin'], useResourcePermissions: () => ({ create: false, manage: true }), usePermission: () => true }))
vi.mock('../../../components/school/classrooms/ClassroomsTab', () => ({ ClassroomsTab: () => <div /> }))

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../../lib/api', () => ({ apiGet }))

import { ClassroomsModule } from '../index'

describe('Classrooms tab count', () => {
  it("counts a teacher's listed classrooms, not the server's page total", async () => {
    apiGet.mockImplementation(async (url: string, query: Record<string, unknown> = {}) => {
      if (url === '/schools/school-1/academic-years/current') return { yearId: 'y83', name: '2083' }
      if (url === '/academics/sections') {
        return query.limit === 1
          ? { items: [], hasMore: true, total: 0 }
          : { items: [{ sectionId: 'en' }, { sectionId: 'ma' }], hasMore: false, total: 2 }
      }
      throw new Error(`unexpected ${url}`)
    })
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ClassroomsModule />
      </QueryClientProvider>,
    )
    // Two reads in a row (current year, then sections): give a loaded CI worker longer than the 1 s default.
    const tab = await screen.findByRole('tab', { name: /Classrooms\s*2/ }, { timeout: 5000 })
    expect(within(tab).getByText('2')).toBeInTheDocument()
  })

  it('shows no zero before the first classroom: the empty state says it (FS-11)', async () => {
    apiGet.mockImplementation(async (url: string) => {
      if (url === '/schools/school-1/academic-years/current') return { yearId: 'y83', name: '2083' }
      if (url === '/academics/sections') return { items: [], hasMore: false, total: 0 }
      throw new Error(`unexpected ${url}`)
    })
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ClassroomsModule />
      </QueryClientProvider>,
    )
    await new Promise((r) => setTimeout(r, 300))
    expect(screen.queryByText(/classrooms? ·/)).not.toBeInTheDocument()
    expect((await screen.findByRole('tab', { name: /Classrooms/ })).textContent).not.toMatch(/\d/)
  })
})
