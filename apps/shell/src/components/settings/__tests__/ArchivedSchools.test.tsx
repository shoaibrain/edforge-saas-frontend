/** Archived schools are listed on Organization for an admin to restore, and only when there is one (R4B-8). */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initSchoolPagesI18n } from '@/pages/settings/school/__tests__/school-pages-i18n'

const svc = vi.hoisted(() => ({ getArchivedSchools: vi.fn() }))
vi.mock('@/services/tenant.service', () => ({ tenantService: svc }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, params, 'aria-label': label }: { children: ReactNode; params: { schoolId: string }; 'aria-label'?: string }) => (
    <a href={`/settings/organization/schools/${params.schoolId}`} aria-label={label}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}))

import { ArchivedSchools } from '../ArchivedSchools'

const show = (enabled = true) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ArchivedSchools tenantId="t-1" enabled={enabled} />
    </QueryClientProvider>,
  )

beforeAll(initSchoolPagesI18n)
afterEach(() => svc.getArchivedSchools.mockReset())

describe('ArchivedSchools', () => {
  it('lists each archived school with a link to restore it', async () => {
    svc.getArchivedSchools.mockResolvedValue([{ id: 's-9', name: 'Old Campus', status: 'archived' }])
    show()
    expect(await screen.findByRole('heading', { name: 'Archived schools' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open Old Campus' })).toHaveAttribute('href', '/settings/organization/schools/s-9')
    expect(svc.getArchivedSchools).toHaveBeenCalledWith('t-1')
  })

  it('draws nothing with none, on a failed read, or for someone who is not an organization admin', async () => {
    svc.getArchivedSchools.mockResolvedValue([])
    const { container, unmount } = show()
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(container).toBeEmptyDOMElement()
    unmount()
    svc.getArchivedSchools.mockRejectedValue(new Error('500'))
    const failed = show()
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(failed.container).toBeEmptyDOMElement()
    failed.unmount()
    svc.getArchivedSchools.mockClear()
    show(false)
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(svc.getArchivedSchools).not.toHaveBeenCalled()
  })
})
