/// <reference types="@testing-library/jest-dom" />
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const SCHOOL = '22222222-2222-4222-8222-222222222222'

vi.mock('../../../lib/api', () => ({ apiGet: vi.fn() }))
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) =>
    select({ user: { assignments: { [SCHOOL]: 'Teacher' }, schoolRoles: { [SCHOOL]: ['Teacher', 'Parent'] } } }),
}))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (select: (s: unknown) => unknown) => select({ activeSchoolId: SCHOOL }),
}))
const path = vi.hoisted(() => ({ current: '/parent-portal/grades' }))
const billReads = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({
  Outlet: () => null,
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: path.current } }),
}))
vi.mock('../../../hooks/useAllStudentInvoices', () => ({ useAllStudentInvoices: billReads }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('../../../components/layout/ErrorBoundary', () => ({ RouteErrorBoundary: ({ children }: { children: React.ReactNode }) => <>{children}</> }))

import { apiGet } from '../../../lib/api'
import ParentPortalLayout from '../ParentPortalLayout'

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
      <ParentPortalLayout />
    </QueryClientProvider>,
  )
}

describe('parent portal access', () => {
  beforeEach(() => {
    mockedGet.mockReset()
    billReads.mockClear()
    path.current = '/parent-portal/grades'
  })

  it.each([
    ['/parent-portal/fees', ['b']],
    ['/parent-portal/grades', []],
  ])('reads the siblings’ bills only on Fees, for the figure on it (%s)', async (pathname, siblings) => {
    path.current = pathname
    mockedGet.mockResolvedValue({ items: [{ studentId: 'a', firstName: 'A', lastName: 'L' }, { studentId: 'b', firstName: 'B', lastName: 'L' }] })
    renderLayout()
    expect((await screen.findAllByText(/A/)).length).toBeGreaterThan(0)
    await waitFor(() => expect([...new Set(billReads.mock.calls.map((c) => c[1]))]).toEqual(siblings))
  })

  it('reads the children as a Parent, even for a teacher who is also a parent', async () => {
    mockedGet.mockResolvedValue({ items: [] })
    renderLayout()
    expect(await screen.findByText('noChildren.title')).toBeInTheDocument()
    expect(mockedGet).toHaveBeenCalledWith('/academics/students', { schoolId: SCHOOL, limit: 50 }, { meta: { roleContext: 'Parent' } })
  })

  it('offers a retry when the scope is unavailable, not "no children"', async () => {
    mockedGet.mockRejectedValue(envelope(503, 'Service Unavailable', 'SCOPE_UNAVAILABLE', 'Unable to resolve data scope right now; try again'))
    renderLayout()
    expect(await screen.findByText('access.scopeUnavailable')).toBeInTheDocument()
    expect(screen.queryByText('noChildren.title')).not.toBeInTheDocument()
    const calls = mockedGet.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'access.retry' }))
    await waitFor(() => expect(mockedGet.mock.calls.length).toBeGreaterThan(calls))
  })

  it('says the account is not a parent here when the server refuses the role, without retrying', async () => {
    mockedGet.mockRejectedValue(envelope(403, 'Forbidden', 'ROLE_CONTEXT_NOT_HELD', 'You do not hold a Parent role at this school'))
    renderLayout()
    expect(await screen.findByText('access.parentNotHeld')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'access.home' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'access.retry' })).not.toBeInTheDocument()
    expect(mockedGet).toHaveBeenCalledTimes(1)
  })

  it('explains an unknown role context in plain words', async () => {
    mockedGet.mockRejectedValue(envelope(400, 'Bad Request', 'INVALID_ROLE_CONTEXT', 'X-Role-Context must be one of Staff, Parent, Student'))
    renderLayout()
    expect(await screen.findByText('access.invalidRole')).toBeInTheDocument()
    expect(screen.getByText('access.invalidRoleHint')).toBeInTheDocument()
  })

  it('offers a retry for any other failure', async () => {
    mockedGet.mockRejectedValue(new Error('Network Error'))
    renderLayout()
    expect(await screen.findByText('access.childrenFailed')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'access.retry' })).toBeInTheDocument()
  })
})
