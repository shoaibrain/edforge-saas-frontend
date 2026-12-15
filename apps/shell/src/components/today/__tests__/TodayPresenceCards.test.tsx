import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRouter } from '@tanstack/react-router'
import { initI18n } from '@edforge/i18n'
import { AdminAdoptionCard, AroundTheSchool, WelcomeFirstVisitCard } from '../index'

const session = vi.hoisted(() => ({ user: null as Record<string, unknown> | null }))
vi.mock('@/stores/auth.store', () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: session.user }),
}))

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  window.localStorage.clear()
  session.user = { id: 'u-me', globalRole: 'TenantAdmin', assignments: {} }
})

afterEach(cleanup)

function withRouter(node: React.ReactNode) {
  const rootRoute = createRootRoute({ component: () => <>{node}<Outlet /></> })
  const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory({ initialEntries: ['/'] }) })
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  )
}

describe('AroundTheSchool', () => {
  it('hides when nobody else is online', () => {
    const { container } = withRouter(<AroundTheSchool colleagues={[{ userId: 'u-me', name: 'Me' }]} />)
    expect(container.querySelector('[role="status"]')).toBeNull()
  })

  it('shows up to 6 avatars and N colleagues here', async () => {
    const now = new Date().toISOString()
    const colleagues = Array.from({ length: 7 }, (_, i) => ({
      userId: `11111111-1111-4111-8111-00000000000${i + 1}`,
      name: `Staff ${i + 1}`,
      lastSeenAt: now,
    }))
    withRouter(<AroundTheSchool colleagues={colleagues} />)
    expect(await screen.findByText('7 colleagues here')).toBeInTheDocument()
  })
})

describe('WelcomeFirstVisitCard', () => {
  it('shows role-based first step and remembers dismissal per user', async () => {
    session.user = { id: 'u-teacher', globalRole: 'TenantUser', assignments: { s1: 'Teacher' } }
    withRouter(<WelcomeFirstVisitCard colleaguesHere={[{ userId: 'u-2', name: 'Sita Rai' }]} />)
    expect(await screen.findByText('Welcome to EdForge')).toBeInTheDocument()
    expect(screen.getByText('Take attendance')).toBeInTheDocument()
    expect(screen.getByText('Sita Rai')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Got it' }))
    expect(screen.queryByText('Welcome to EdForge')).not.toBeInTheDocument()
    expect(window.localStorage.getItem('edforge.welcome.dismissed.u-teacher')).toBe('1')
  })
})

describe('AdminAdoptionCard', () => {
  it('shows N of M staff opened EdForge this week for leaders', async () => {
    const now = new Date().toISOString()
    withRouter(
      <AdminAdoptionCard
        totalStaff={36}
        summaryItems={[
          { userId: 'u-1', lastSeenAt: now },
          { userId: 'u-2', band: 'week' },
          { userId: 'u-3', band: 'never' },
        ]}
      />,
    )
    expect(await screen.findByText('2 of 36 staff opened EdForge this week')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: "See who hasn't" })).toBeInTheDocument()
  })
})
