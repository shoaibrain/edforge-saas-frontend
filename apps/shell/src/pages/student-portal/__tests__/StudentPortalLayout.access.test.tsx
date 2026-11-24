/// <reference types="@testing-library/jest-dom" />
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const SCHOOL = '22222222-2222-4222-8222-222222222222'

vi.mock('../../../lib/api', () => ({ apiGet: vi.fn() }))
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: { assignments: { [SCHOOL]: 'Student' } } }),
}))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (select: (s: unknown) => unknown) => select({ activeSchoolId: SCHOOL }),
}))
vi.mock('@tanstack/react-router', () => ({ Outlet: () => <p>portal page</p> }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('../../../components/layout/ErrorBoundary', () => ({ RouteErrorBoundary: ({ children }: { children: React.ReactNode }) => <>{children}</> }))

import { apiGet } from '../../../lib/api'
import StudentPortalLayout from '../StudentPortalLayout'

const mockedGet = apiGet as unknown as ReturnType<typeof vi.fn>

function envelope(statusCode: number, errorCode: string, code: string, message: string) {
  return Object.assign(new Error(message), {
    response: { status: statusCode, data: { statusCode, errorCode, code, message, timestamp: '2026-11-23T00:00:00.000Z', path: '/academics/students' } },
  })
}

function renderLayout() {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  return render(
    <QueryClientProvider client={client}>
      <StudentPortalLayout />
    </QueryClientProvider>,
  )
}

describe('student portal access', () => {
  beforeEach(() => {
    mockedGet.mockReset()
  })

  it('reads the student record as a Student and opens the portal', async () => {
    mockedGet.mockResolvedValue({ items: [{ studentId: 's-1', firstName: 'A', lastName: 'B', email: '', schoolId: SCHOOL }] })
    renderLayout()
    expect(await screen.findByText('portal page')).toBeInTheDocument()
    expect(mockedGet).toHaveBeenCalledWith('/academics/students', { schoolId: SCHOOL, limit: 1 }, { meta: { roleContext: 'Student' } })
  })

  it('says no record was found only when the read succeeded and was empty', async () => {
    mockedGet.mockResolvedValue({ items: [] })
    renderLayout()
    expect(await screen.findByText('noStudent.title')).toBeInTheDocument()
  })

  it('offers a retry when the scope is unavailable', async () => {
    mockedGet.mockRejectedValue(envelope(503, 'Service Unavailable', 'SCOPE_UNAVAILABLE', 'Unable to resolve data scope right now; try again'))
    renderLayout()
    expect(await screen.findByText('access.scopeUnavailable')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'access.retry' })).toBeInTheDocument()
    expect(screen.queryByText('noStudent.title')).not.toBeInTheDocument()
  })

  it('says the account is not a student here when the server refuses the role', async () => {
    mockedGet.mockRejectedValue(envelope(403, 'Forbidden', 'ROLE_CONTEXT_NOT_HELD', 'You do not hold a Student role at this school'))
    renderLayout()
    expect(await screen.findByText('access.studentNotHeld')).toBeInTheDocument()
    expect(mockedGet).toHaveBeenCalledTimes(1)
  })
})
