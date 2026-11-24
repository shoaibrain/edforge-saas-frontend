/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { CurriculumModule } from '../index'

const perms = { create: true }
const apiGet = vi.fn()
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => ({}) }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ create: perms.create, edit: false }) }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../lib/api', () => ({ api: {}, apiGet: (...a: unknown[]) => apiGet(...a) }))
vi.mock('../../../components/school/curriculum/CoursesTab', () => ({ CoursesTab: () => <div>courses tab</div> }))
vi.mock('../../../components/school/curriculum/GradeMapTab', () => ({ GradeMapTab: () => <div>grade map</div> }))

function renderModule() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <CurriculumModule />
    </QueryClientProvider>,
  )
}

describe('Curriculum module', () => {
  it("counts active courses on the Courses tab from the server's total and opens on it", async () => {
    apiGet.mockResolvedValue({ items: [], hasMore: false, total: 31 })
    renderModule()
    expect(await screen.findByRole('tab', { name: /Courses.*31/ })).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/academics/courses', { schoolId: 'school-1', isActive: true, limit: 1 })
    expect(screen.getByText('courses tab')).toBeInTheDocument()
  })

  it('shows no count when the server could not count', async () => {
    apiGet.mockResolvedValue({ items: [], hasMore: false })
    renderModule()
    await vi.waitFor(() => expect(apiGet).toHaveBeenCalled())
    expect(screen.getByRole('tab', { name: /Courses/ })).not.toHaveTextContent(/\d/)
  })

  it('shows Add course in the tab row only with create permission', () => {
    apiGet.mockResolvedValue({ items: [], hasMore: false, total: 2 })
    perms.create = true
    const view = renderModule()
    expect(screen.getByRole('button', { name: 'Add course' })).toBeInTheDocument()
    view.unmount()
    perms.create = false
    renderModule()
    expect(screen.queryByRole('button', { name: 'Add course' })).not.toBeInTheDocument()
  })
})
