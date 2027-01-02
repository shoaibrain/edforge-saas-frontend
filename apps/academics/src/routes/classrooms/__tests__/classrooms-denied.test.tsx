/**
 * #1099: an Accountant holds neither scheduling:view nor grades:view. Classrooms says the
 * list is not open to the role instead of reading it and showing a connection error, in the
 * reviewed Classes screen's words (FS-11, classes/list.html `no-access`).
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const search = vi.hoisted(() => ({ value: {} as Record<string, string> }))
const allowed = vi.hoisted(() => new Set<string>())
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => search.value }))
vi.mock('../../../hooks/useTermLine', () => ({ useTermLine: () => 'Winter term' }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/abac', () => ({
  useResourcePermissions: () => ({ create: false }),
  usePermission: (_action: string, resource: string) => allowed.has(resource),
}))
vi.mock('../../../components/school/classrooms/ClassroomsTab', () => ({ ClassroomsTab: () => <div>classrooms-list</div> }))
vi.mock('../../../components/school/gradebook/GradebookTab', () => ({ GradebookTab: () => <div>gradebook-list</div> }))

const apiGet = vi.hoisted(() => vi.fn(async () => ({ items: [], hasMore: false, total: 0 })))
vi.mock('../../../lib/api', () => ({ apiGet }))

import { ClassroomsModule } from '../index'

function renderModule() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ClassroomsModule />
    </QueryClientProvider>,
  )
}

describe('Classrooms without access', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  beforeEach(() => {
    allowed.clear()
    search.value = {}
    apiGet.mockClear()
  })

  it("refuses under the Classes title in the review's words, with a way back, and reads nothing without scheduling:view", () => {
    renderModule()
    expect(screen.getByRole('heading', { level: 1, name: 'Classes' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Classes are for teaching staff' })).toBeInTheDocument()
    expect(screen.getByText('You can find any student in Students. Your school admin can give you more access.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Today' })).toHaveAttribute('href', '/home')
    expect(screen.queryByText(/check your connection/i)).toBeNull()
    expect(screen.queryByText('classrooms-list')).toBeNull()
    expect(apiGet).not.toHaveBeenCalled()
  })

  it('refuses the list to office staff, who may view the timetable but not the courses it reads', () => {
    allowed.add('scheduling')
    renderModule()
    expect(screen.getByRole('heading', { level: 2, name: 'Classes are for teaching staff' })).toBeInTheDocument()
    expect(apiGet).not.toHaveBeenCalled()
  })

  it('shows the no-access state on the Gradebook tab without grades:view', () => {
    allowed.add('scheduling')
    search.value = { tab: 'gradebook' }
    renderModule()
    expect(document.querySelector('[data-list-state="denied"]')).not.toBeNull()
    expect(screen.queryByText('gradebook-list')).toBeNull()
  })
})
