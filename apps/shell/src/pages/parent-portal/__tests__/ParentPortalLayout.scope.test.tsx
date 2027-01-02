/// <reference types="@testing-library/jest-dom" />
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'

const SCHOOL = '22222222-2222-4222-8222-222222222222'

vi.mock('../../../lib/api', () => ({ apiGet: vi.fn() }))
const account = vi.hoisted(() => ({
  read: true,
  shell: null as null | { profileLoadFailed: boolean; schoolsLoadFailed: boolean; activeSchool: unknown; retryProfileLoad: () => void },
}))
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) =>
    select({ user: account.read ? { assignments: { [SCHOOL]: 'Teacher' }, schoolRoles: { [SCHOOL]: ['Teacher', 'Parent'] } } : { assignments: {} } }),
}))
vi.mock('../../../lib/shell-context', () => ({ useOptionalShell: () => account.shell }))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (select: (s: unknown) => unknown) => select({ activeSchoolId: SCHOOL }),
}))
const at = vi.hoisted(() => ({ search: {} as { child?: string } }))
vi.mock('@tanstack/react-router', () => ({
  Outlet: () => null,
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: '/parent-portal/grades', search: at.search } }),
}))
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

const TWO = {
  items: [
    { studentId: 'first', firstName: 'Ana', lastName: 'Reed' },
    { studentId: 'second', firstName: 'Ben', lastName: 'Reed' },
  ],
}

describe('the child a parent page is about', () => {
  beforeEach(() => {
    mockedGet.mockReset()
    mockedGet.mockResolvedValue(TWO)
    at.search = {}
  })

  it.each([
    ['the one the address names', 'second', 'Ben Reed'],
    ['the first, when it names none', undefined, 'Ana Reed'],
    ['the first, when it names a child that is not theirs', 'someone-else', 'Ana Reed'],
  ])('is %s', async (_what, child, name) => {
    at.search = child ? { child } : {}
    renderLayout()
    expect(await screen.findByRole('button', { name: new RegExp(name) })).toBeInTheDocument()
  })
})

describe('the child picker by keyboard', () => {
  beforeEach(() => {
    mockedGet.mockReset()
    mockedGet.mockResolvedValue(TWO)
    at.search = {}
  })

  it('says it is open, marks the chosen child, and closes on Escape with focus back', async () => {
    renderLayout()
    const toggle = await screen.findByRole('button', { name: /Ana Reed/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const other = screen.getByRole('button', { name: /Ben Reed/ })
    expect(other).not.toHaveAttribute('aria-current')
    expect(screen.getAllByRole('button', { name: /Ana Reed/ })[1]).toHaveAttribute('aria-current', 'true')
    other.focus()
    fireEvent.keyDown(other, { key: 'Escape' })
    expect(screen.queryByRole('button', { name: /Ben Reed/ })).not.toBeInTheDocument()
    expect(toggle).toHaveFocus()
  })
})

describe('parent portal access', () => {
  beforeEach(() => {
    mockedGet.mockReset()
    account.read = true
    account.shell = null
  })

  it('says it could not load, not "no children", when the account read was refused', async () => {
    const retryProfileLoad = vi.fn()
    account.read = false
    account.shell = { profileLoadFailed: true, schoolsLoadFailed: false, activeSchool: {}, retryProfileLoad }
    renderLayout()
    expect(await screen.findByText('access.childrenFailed')).toBeInTheDocument()
    expect(screen.queryByText('noChildren.title')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'access.retry' }))
    expect(retryProfileLoad).toHaveBeenCalled()
  })

  it('says it could not load when the schools read was refused', async () => {
    account.read = false
    account.shell = { profileLoadFailed: false, schoolsLoadFailed: true, activeSchool: null, retryProfileLoad: vi.fn() }
    renderLayout()
    expect(await screen.findByText('access.childrenFailed')).toBeInTheDocument()
    expect(screen.queryByText('noChildren.title')).not.toBeInTheDocument()
  })

  it('reads the children as a Parent, even for a teacher who is also a parent', async () => {
    mockedGet.mockResolvedValue({ items: [] })
    renderLayout()
    expect(await screen.findByText('noChildren.title')).toBeInTheDocument()
    expect(mockedGet).toHaveBeenCalledWith('/academics/students', { schoolId: SCHOOL, limit: 50 }, { meta: { roleContext: 'Parent' } })
  })

  it('does not say "no children" while offline with nothing read', () => {
    onlineManager.setOnline(false)
    renderLayout()
    expect(screen.queryByText('noChildren.title')).not.toBeInTheDocument()
    onlineManager.setOnline(true)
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
