/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { resetViewport, setLandscapePhone, setPhone } from '../../../../../../test-utils/phone'
import { CurriculumModule } from '../index'

const perms = { create: true }
const search: { tab?: string } = { tab: 'courses' }
const apiGet = vi.fn()
const navigate = vi.fn()
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => search }))
vi.mock('@edforge/abac', () => ({ usePermission: () => true, useResourcePermissions: () => ({ create: perms.create, edit: false }) }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../lib/api', () => ({ api: {}, apiGet: (...a: unknown[]) => apiGet(...a) }))
vi.mock('../../../components/school/curriculum/CourseGrid', () => ({ CourseGrid: () => <div>course grid</div> }))
vi.mock('../../../components/school/curriculum/CoursesTab', () => ({ CoursesTab: () => <div>courses tab</div> }))
vi.mock('../../../components/school/curriculum/GradeMapTab', () => ({ GradeMapTab: () => <div>grade map</div> }))
vi.mock('../../../components/school/curriculum/StandardsTab', () => ({ StandardsTab: () => <div>standards</div> }))
vi.mock('../../../components/school/curriculum/PhoneCurriculum', () => ({ PhoneCurriculum: () => <div>phone list</div> }))

function renderModule() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <CurriculumModule />
    </QueryClientProvider>,
  )
}

describe('Curriculum module', () => {
  it('opens on the course grid, with the list and standards behind ?tab', () => {
    search.tab = undefined
    renderModule()
    expect(screen.getByText('course grid')).toBeInTheDocument()
    search.tab = 'courses'
  })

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

  it('is a linked page: its head leads back to Academics at every width, with its title and count (S10-04)', async () => {
    apiGet.mockResolvedValue({ items: [], hasMore: false, total: 31 })
    navigate.mockReset()
    renderModule()
    expect(screen.getByRole('heading', { level: 1, name: 'Curriculum' })).toBeInTheDocument()
    expect(await screen.findByText('31 courses')).toBeInTheDocument()
    const back = screen.getByRole('link', { name: 'Academics' })
    expect(back).toHaveAttribute('href', '/academics')
    expect(back.className).not.toMatch(/(^|\s)hidden(\s|$)/)
    fireEvent.click(back)
    expect(navigate).toHaveBeenCalledWith({ to: '/', search: {} })
  })

  it('shows Add course in the head only with create permission', () => {
    apiGet.mockResolvedValue({ items: [], hasMore: false, total: 2 })
    perms.create = true
    navigate.mockReset()
    const view = renderModule()
    const add = screen.getAllByRole('button', { name: 'Add course' })
    expect(add.length).toBeGreaterThan(0)
    fireEvent.click(add[0]!)
    expect(navigate).toHaveBeenCalledWith({ to: '/curriculum/create' })
    view.unmount()
    perms.create = false
    renderModule()
    expect(screen.queryByRole('button', { name: 'Add course' })).not.toBeInTheDocument()
    perms.create = true
  })

  it('leaves the head plain before the first course: no zero count and no Add course, which the empty state carries (FS-11)', async () => {
    apiGet.mockResolvedValue({ items: [], hasMore: false, total: 0 })
    perms.create = true
    renderModule()
    await vi.waitFor(() => expect(apiGet).toHaveBeenCalled())
    await act(() => new Promise((r) => setTimeout(r, 0)))
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: 'Add course' })).not.toBeInTheDocument())
    expect(screen.getByRole('tab', { name: /Courses/ })).not.toHaveTextContent(/\d/)
    expect(screen.queryByText(/0 courses/)).not.toBeInTheDocument()
  })

  it.each(['standards', 'grade-levels'])('keeps Add course off the %s tab', async (tab) => {
    apiGet.mockResolvedValue({ items: [], hasMore: false, total: 2 })
    search.tab = tab
    renderModule()
    expect(await screen.findByRole('tab', { name: /Courses/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add course' })).not.toBeInTheDocument()
    search.tab = 'courses'
  })

  it.each([
    ['upright', setPhone],
    ['on its side', setLandscapePhone],
  ])('is a plain list on a phone %s (CU-1), with no tabs', (_how, size) => {
    apiGet.mockResolvedValue({ items: [], hasMore: false, total: 2 })
    size()
    renderModule()
    expect(screen.getByText('phone list')).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Courses/ })).not.toBeInTheDocument()
    resetViewport()
  })
})
