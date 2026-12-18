/**
 * #1099: an Accountant holds no scheduling:view. Classes says the list is not
 * open to the role instead of reading it and showing a connection error, in the
 * reviewed Classes screen's words (FS-11, classes/list.html `no-access`).
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'

const search = vi.hoisted(() => ({ value: {} as Record<string, string> }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => search.value, Navigate: () => null }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ create: false }), usePermission: () => false }))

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

describe('Classes without access', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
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
    expect(apiGet).not.toHaveBeenCalled()
  })

  it('keeps the policies and the monthly report closed too', () => {
    for (const s of [{ tab: 'policies' }, { tab: 'attendance', mode: 'report' }] as Record<string, string>[]) {
      search.value = s
      renderModule()
    }
    expect(screen.getAllByText('Classes are for teaching staff')).toHaveLength(2)
    expect(apiGet).not.toHaveBeenCalled()
  })
})
